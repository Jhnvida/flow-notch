import {
    Folder02Icon,
    MusicNote03Icon,
    Settings01Icon,
    SparklesIcon,
    Tick02Icon,
    Timer02Icon,
    VolumeHighIcon,
    VolumeLowIcon,
    VolumeMute02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type AgentSession, type AgentStatePayload, useAgentStore } from "../../stores/useAgentStore";
import { formatTimeMs, useFocusStore } from "../../stores/useFocusStore";
import { type MediaPayload, useMediaStore } from "../../stores/useMediaStore";
import { getUnifiedNotchDimensions, isVerticalAnchor, type PillId, usePillsStore } from "../../stores/usePillsStore";
import { useShelfStore } from "../../stores/useShelfStore";
import { animateSlidingIndicator, ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { AnchorPosition } from "../../types";
import { AgentModule } from "../modules/agent/AgentModule";
import { CircularProgress } from "../modules/focus/CircularProgress";
import { CompactFocus } from "../modules/focus/CompactFocus";
import { FocusModule } from "../modules/focus/FocusModule";
import { CompactMedia } from "../modules/media/CompactMedia";
import { CompactProgressBar } from "../modules/media/CompactProgressBar";
import { MediaModule } from "../modules/media/MediaModule";
import { SettingsModule } from "../modules/settings/SettingsModule";
import { ShelfModule } from "../modules/shelf/ShelfModule";
import { CrossfadeImage } from "../ui/CrossfadeImage";
import { type LogicalRect, NotchShell } from "./NotchShell";
import { computeTrayMenuRect, TrayContextMenu, type TrayMenuState } from "./TrayContextMenu";

const MODULE_META: Record<PillId, { label: string; icon: IconSvgElement }> = {
    media: { label: "Mídia", icon: MusicNote03Icon },
    shelf: { label: "Arquivos", icon: Folder02Icon },
    focus: { label: "Foco", icon: Timer02Icon },
    agent: { label: "IA", icon: SparklesIcon },
};

const MODULE_ORDER: readonly PillId[] = ["media", "shelf", "focus", "agent"];

interface VolumeHudState {
    level: number;
    muted: boolean;
}

function CompactVolumeHud({ vertical, volume }: { vertical: boolean; volume: VolumeHudState }) {
    const pct = Math.round(volume.level * 100);
    const volumeIcon = volume.muted || pct === 0 ? VolumeMute02Icon : pct < 50 ? VolumeLowIcon : VolumeHighIcon;

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-between gap-2 py-3">
                <span
                    className="tabular-nums text-[10px] leading-none font-medium"
                    style={{
                        color: "var(--ink-secondary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {pct}%
                </span>
                <div
                    className="relative flex w-1.5 flex-1 overflow-hidden rounded-full"
                    style={{ background: "var(--surface-control)" }}
                >
                    <div
                        className="absolute inset-x-0 bottom-0 h-full w-full rounded-full"
                        style={{
                            background: "var(--ink-primary)",
                            opacity: volume.muted ? 0.35 : 0.9,
                            transformOrigin: "bottom center",
                            transform: `scaleY(${Math.max(0.04, volume.level).toFixed(4)})`,
                            transition: "transform var(--dur-micro) var(--ease-snap)",
                        }}
                    />
                </div>
                <HugeiconsIcon
                    icon={volumeIcon}
                    size={14}
                    strokeWidth={1.85}
                    style={{
                        color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)",
                        transform: "rotate(90deg)",
                    }}
                />
            </div>
        );
    }

    return (
        <div className="flex h-full w-full items-center gap-2.5 px-3">
            <HugeiconsIcon
                icon={volumeIcon}
                size={14}
                strokeWidth={1.85}
                className="shrink-0"
                style={{ color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)" }}
            />
            <div
                className="relative h-1.5 flex-1 overflow-hidden rounded-full"
                style={{ background: "var(--surface-control)" }}
            >
                <div
                    className="absolute inset-y-0 left-0 h-full w-full rounded-full"
                    style={{
                        background: "var(--ink-primary)",
                        opacity: volume.muted ? 0.35 : 0.9,
                        transformOrigin: "left center",
                        transform: `scaleX(${Math.max(0.04, volume.level).toFixed(4)})`,
                        transition: "transform var(--dur-micro) var(--ease-snap)",
                    }}
                />
            </div>
            <span
                className="w-7 shrink-0 text-right tabular-nums text-[11px] leading-none font-medium"
                style={{ color: "var(--ink-secondary)" }}
            >
                {pct}%
            </span>
        </div>
    );
}

function CompactAgent({ vertical, session }: { vertical: boolean; session: AgentSession }) {
    const isDone = session.state === "done";

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 py-3">
                <HugeiconsIcon
                    icon={isDone ? Tick02Icon : SparklesIcon}
                    size={13}
                    strokeWidth={2}
                    className="shrink-0"
                    style={{ color: "var(--ink-primary)" }}
                />
                <span
                    className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[11px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{
                        color: "var(--ink-primary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {session.detail}
                </span>
            </div>
        );
    }

    return (
        <div className="flex h-full w-full items-center gap-2 px-3">
            <HugeiconsIcon
                icon={isDone ? Tick02Icon : SparklesIcon}
                size={13}
                strokeWidth={2}
                className="shrink-0"
                style={{ color: "var(--ink-primary)" }}
            />
            <span
                className="min-w-0 flex-1 truncate text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                style={{ color: "var(--ink-primary)" }}
            >
                {session.detail}
            </span>
            <span className="shrink-0 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                {session.agent}
            </span>
        </div>
    );
}

function CompactFocusAlert({ vertical, kind }: { vertical: boolean; kind: "focus-done" | "break-done" }) {
    const label = kind === "focus-done" ? "Foco concluído" : "Pausa concluída";

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 py-3">
                <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                    style={{ background: "var(--ink-primary)", color: "var(--btn-primary-fg)" }}
                >
                    <HugeiconsIcon icon={Tick02Icon} size={10} strokeWidth={2.6} />
                </span>
                <span
                    className="truncate text-[11px] leading-none font-medium tracking-[-0.01em]"
                    style={{
                        color: "var(--ink-primary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {label}
                </span>
            </div>
        );
    }

    return (
        <div className="flex h-full w-full items-center justify-center gap-2 px-3">
            <span
                className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                style={{ background: "var(--ink-primary)", color: "var(--btn-primary-fg)" }}
            >
                <HugeiconsIcon icon={Tick02Icon} size={10} strokeWidth={2.6} />
            </span>
            <span
                className="truncate text-[12px] leading-none font-medium tracking-[-0.01em]"
                style={{ color: "var(--ink-primary)" }}
            >
                {label}
            </span>
        </div>
    );
}

function IdleNotchPill({ vertical, hasShelfItems }: { vertical: boolean; hasShelfItems: boolean }) {
    return (
        <div className="relative flex h-full w-full items-center justify-center gap-1.5">
            <span
                aria-hidden="true"
                className={vertical ? "h-5 w-[2.5px] rounded-full" : "h-[2.5px] w-5 rounded-full"}
                style={{
                    background: "var(--ink-tertiary)",
                    opacity: 0.42,
                }}
            />
            {hasShelfItems && (
                <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full"
                    style={{
                        background: "var(--ink-secondary)",
                        opacity: 0.72,
                    }}
                />
            )}
        </div>
    );
}

function CompactDuo({ vertical, anchor }: { vertical: boolean; anchor: AnchorPosition }) {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const audioLevels = useMediaStore((s) => s.audioLevels);

    const focusStatus = useFocusStore((s) => s.status);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);
    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    if (vertical) {
        return (
            <div className="relative flex h-full w-full flex-col items-center justify-between gap-2 py-2.5">
                <div className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-hidden">
                    {thumbnail && (
                        <CrossfadeImage
                            src={thumbnail}
                            className="h-5 w-5 shrink-0 rounded-[5px]"
                            style={{ border: "1px solid var(--rim-base)" }}
                        />
                    )}
                    <span
                        className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[11px] leading-[1.2] font-medium tracking-[-0.01em]"
                        style={{
                            color: "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
                        }}
                    >
                        {title}
                    </span>
                </div>

                <div aria-hidden="true" className="flex w-3.5 shrink-0 flex-col items-center gap-[2px]">
                    {audioLevels.map((level, idx) => {
                        const scaleX = isPlaying ? Math.max(0.18, Math.min(1, level)) : 0.18;
                        return (
                            <span
                                key={idx}
                                className="block h-0.5 w-full rounded-full transition-[transform,opacity]"
                                style={{
                                    background: "var(--ink-primary)",
                                    opacity: isPlaying ? 0.85 : 0.28,
                                    transformOrigin: "center center",
                                    transform: `scaleX(${scaleX.toFixed(3)})`,
                                    transitionDuration: "var(--dur-micro)",
                                    transitionTimingFunction: "var(--ease-snap)",
                                }}
                            />
                        );
                    })}
                </div>

                <span aria-hidden="true" className="h-px w-3.5 shrink-0" style={{ background: "var(--rim-subtle)" }} />

                <div className="flex shrink-0 flex-col items-center gap-1.5">
                    <CircularProgress
                        progress={remainingProgress}
                        size={14}
                        strokeWidth={1.8}
                        muted={focusStatus === "paused"}
                    />
                    <span
                        className="tabular-nums text-[11px] leading-none font-medium tracking-[-0.02em]"
                        style={{
                            color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
                        }}
                    >
                        {formatTimeMs(remainingMs)}
                    </span>
                </div>

                <CompactProgressBar vertical anchor={anchor} />
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {thumbnail && (
                    <CrossfadeImage
                        src={thumbnail}
                        className="h-5 w-5 shrink-0 rounded-[5px]"
                        style={{ border: "1px solid var(--rim-base)" }}
                    />
                )}
                <span
                    className="truncate text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>

            <div aria-hidden="true" className="flex h-3.5 shrink-0 items-center gap-[2px]">
                {audioLevels.map((level, idx) => {
                    const scaleY = isPlaying ? Math.max(0.18, Math.min(1, level)) : 0.18;
                    return (
                        <span
                            key={idx}
                            className="block h-full w-0.5 rounded-full transition-[transform,opacity]"
                            style={{
                                background: "var(--ink-primary)",
                                opacity: isPlaying ? 0.85 : 0.28,
                                transformOrigin: "center center",
                                transform: `scaleY(${scaleY.toFixed(3)})`,
                                transitionDuration: "var(--dur-micro)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        />
                    );
                })}
            </div>

            <span aria-hidden="true" className="h-3.5 w-px shrink-0" style={{ background: "var(--rim-subtle)" }} />

            <div className="flex shrink-0 items-center gap-1.5">
                <CircularProgress
                    progress={remainingProgress}
                    size={14}
                    strokeWidth={1.8}
                    muted={focusStatus === "paused"}
                />
                <span
                    className="tabular-nums text-[11px] leading-none font-medium tracking-[-0.02em]"
                    style={{
                        color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                    }}
                >
                    {formatTimeMs(remainingMs)}
                </span>
            </div>

            <CompactProgressBar anchor={anchor} />
        </div>
    );
}

function getDirectionalBackdropLayout(anchor: AnchorPosition, theme: "smoked" | "crystal") {
    const base = theme === "crystal" ? "245,245,247" : "0,0,0";

    if (anchor === "center-left") {
        return {
            imageClass: "absolute inset-y-0 left-0 h-full w-[55%]",
            mask: "linear-gradient(to right, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.08) 82%, transparent 100%)",
            scrim: `linear-gradient(90deg, rgba(${base},0.48) 0%, rgba(${base},0.34) 45%, rgba(${base},0.88) 100%)`,
        };
    }

    if (anchor === "center-right") {
        return {
            imageClass: "absolute inset-y-0 right-0 h-full w-[55%]",
            mask: "linear-gradient(to left, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.08) 82%, transparent 100%)",
            scrim: `linear-gradient(270deg, rgba(${base},0.48) 0%, rgba(${base},0.34) 45%, rgba(${base},0.88) 100%)`,
        };
    }

    if (anchor.startsWith("bottom-")) {
        return {
            imageClass: "absolute inset-x-0 bottom-0 h-[64%] w-full",
            mask: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.08) 82%, transparent 100%)",
            scrim: `linear-gradient(0deg, rgba(${base},0.5) 0%, rgba(${base},0.36) 48%, rgba(${base},0.9) 100%)`,
        };
    }

    return {
        imageClass: "absolute inset-x-0 top-0 h-[64%] w-full",
        mask: "linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.42) 48%, rgba(0,0,0,0.08) 82%, transparent 100%)",
        scrim: `linear-gradient(180deg, rgba(${base},0.5) 0%, rgba(${base},0.36) 48%, rgba(${base},0.9) 100%)`,
    };
}

export function OverlayStage() {
    const anchor = usePillsStore((s) => s.anchor);
    const expanded = usePillsStore((s) => s.expanded);
    const activeModule = usePillsStore((s) => s.activeModule);
    const isSettingsOpen = usePillsStore((s) => s.isSettingsOpen);
    const isRecordingShortcut = usePillsStore((s) => s.isRecordingShortcut);
    const theme = usePillsStore((s) => s.theme);

    const setActiveModule = usePillsStore((s) => s.setActiveModule);
    const expandContextual = usePillsStore((s) => s.expandContextual);
    const collapse = usePillsStore((s) => s.collapse);
    const toggleSettings = usePillsStore((s) => s.toggleSettings);

    const isFocusRunning = useFocusStore((s) => s.status === "running");
    const focusStatus = useFocusStore((s) => s.status);
    const focusRemainingMs = useFocusStore((s) => s.remainingMs);
    const focusCompletionAlert = useFocusStore((s) => s.completionAlert);
    const clearFocusCompletionAlert = useFocusStore((s) => s.clearCompletionAlert);
    const agentSessions = useAgentStore((s) => s.sessions);
    const agentAlert = useAgentStore((s) => s.alert);
    const clearAgentAlert = useAgentStore((s) => s.clearAlert);
    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaThumbnail = useMediaStore((s) => s.thumbnail);
    const isShelfDragOver = useShelfStore((s) => s.isDragOver);
    const shelfItemCount = useShelfStore((s) => s.items.length);

    const notchRectRef = useRef<LogicalRect | null>(null);
    const trayMenuRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
    const externalOpenGraceUntilRef = useRef(0);
    const moduleContentRef = useRef<HTMLDivElement>(null);
    const collapsedInnerRef = useRef<HTMLDivElement>(null);
    const navIndicatorRef = useRef<HTMLSpanElement>(null);
    const navIndicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const navBtnRefs = useRef<Record<PillId, HTMLButtonElement | null>>({
        media: null,
        shelf: null,
        focus: null,
        agent: null,
    });
    const navInitRef = useRef(false);
    const prevViewKeyRef = useRef<string>(isSettingsOpen ? "settings" : activeModule);
    const prevCollapsedModeRef = useRef<string>("idle");
    const volumeHudTimerRef = useRef<number | null>(null);
    const [notchPulse, setNotchPulse] = useState(0);
    const [focusAlertHighlight, setFocusAlertHighlight] = useState(false);
    const [volumeHud, setVolumeHud] = useState<VolumeHudState | null>(null);
    const [trayMenu, setTrayMenu] = useState<TrayMenuState | null>(null);
    const [hydrated, setHydrated] = useState(false);
    const [viewport, setViewport] = useState(() => ({
        w: window.innerWidth,
        h: window.innerHeight,
    }));

    const viewKey = isSettingsOpen ? "settings" : activeModule;

    useEffect(() => {
        const prev = prevViewKeyRef.current;
        prevViewKeyRef.current = viewKey;
        if (prev === viewKey || !expanded || !moduleContentRef.current) return;

        const reduced = prefersReducedMotion();
        const orderIndex = (key: string) => {
            if (key === "settings") return 4;
            return MODULE_ORDER.indexOf(key as PillId);
        };
        const dir = orderIndex(viewKey) >= orderIndex(prev) ? 1 : -1;

        gsap.fromTo(
            moduleContentRef.current,
            {
                autoAlpha: 0,
                x: reduced ? 0 : dir * 6,
                y: reduced ? 0 : 1.5,
            },
            {
                autoAlpha: 1,
                x: 0,
                y: 0,
                clearProps: "transform",
                duration: motionDuration(ISLAND_MOTION.tabContent.duration),
                ease: ISLAND_MOTION.tabContent.ease,
                overwrite: "auto",
            },
        );
    }, [viewKey, expanded]);

    useEffect(() => {
        const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    const syncRectsToRust = useCallback(() => {
        const list: { id: string; x: number; y: number; width: number; height: number }[] = [];
        if (notchRectRef.current) {
            list.push(notchRectRef.current);
        }
        if (trayMenuRectRef.current) {
            list.push({ id: "tray-menu", ...trayMenuRectRef.current });
        }
        invoke("set_pill_rects", { rects: list }).catch(() => {});
    }, []);

    const handleRectChange = useCallback(
        (rect: LogicalRect) => {
            notchRectRef.current = rect;
            syncRectsToRust();
        },
        [syncRectsToRust],
    );

    const trayMenuRect = useMemo(
        () => (trayMenu ? computeTrayMenuRect(trayMenu, viewport.w, viewport.h) : null),
        [trayMenu, viewport.w, viewport.h],
    );

    useEffect(() => {
        trayMenuRectRef.current = trayMenuRect;
        syncRectsToRust();
    }, [trayMenuRect, syncRectsToRust]);

    useEffect(() => {
        if (!isFocusRunning) return;
        const id = window.setInterval(() => {
            useFocusStore.getState().tick();
        }, 250);
        return () => window.clearInterval(id);
    }, [isFocusRunning]);

    useEffect(() => {
        let cancelled = false;
        let unlistenState: (() => void) | undefined;
        let unlistenAudio: (() => void) | undefined;

        invoke<MediaPayload>("media_get_state")
            .then((initial) => {
                if (!cancelled) useMediaStore.getState().applyState(initial);
            })
            .catch(() => {});

        listen<MediaPayload>("media://state-changed", (event) => {
            useMediaStore.getState().applyState(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenState = fn;
            })
            .catch(() => {});

        listen<[number, number, number, number]>("media://audio-levels", (event) => {
            useMediaStore.getState().setAudioLevels(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenAudio = fn;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlistenState?.();
            unlistenAudio?.();
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        let unlistenTheme: (() => void) | undefined;
        let unlistenSettings: (() => void) | undefined;
        let unlistenAnchor: (() => void) | undefined;
        let unlistenToggle: (() => void) | undefined;
        let unlistenOpenSettings: (() => void) | undefined;
        let unlistenOutside: (() => void) | undefined;
        let unlistenTrayMenu: (() => void) | undefined;
        let unlistenTrayDismiss: (() => void) | undefined;

        Promise.all([
            invoke<{ anchor?: AnchorPosition; opacity?: number }>("settings_get").catch(() => null),
            invoke<string>("settings_get_effective_theme").catch(() => null),
        ])
            .then(([cfg, resolvedTheme]) => {
                if (cancelled) return;
                if (cfg?.anchor) {
                    usePillsStore.getState().setAnchor(cfg.anchor);
                }
                if (typeof cfg?.opacity === "number") {
                    usePillsStore.getState().setOpacity(cfg.opacity);
                }
                if (resolvedTheme) {
                    usePillsStore.getState().setTheme(resolvedTheme === "crystal" ? "crystal" : "smoked");
                }
            })
            .finally(() => {
                if (!cancelled) setHydrated(true);
            });

        listen<string>("settings://theme-changed", (event) => {
            usePillsStore.getState().setTheme(event.payload === "crystal" ? "crystal" : "smoked");
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenTheme = fn;
            })
            .catch(() => {});

        listen<{ anchor?: AnchorPosition; opacity?: number }>("settings://changed", (event) => {
            if (event.payload?.anchor) {
                usePillsStore.getState().setAnchor(event.payload.anchor);
            }
            if (typeof event.payload?.opacity === "number") {
                usePillsStore.getState().setOpacity(event.payload.opacity);
            }
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenSettings = fn;
            })
            .catch(() => {});

        listen<AnchorPosition>("window://anchor-changed", (event) => {
            usePillsStore.getState().setAnchor(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenAnchor = fn;
            })
            .catch(() => {});

        listen("island://toggle-expand", () => {
            const hasMedia = useMediaStore.getState().hasSession;
            const hasFocus = useFocusStore.getState().status !== "idle";
            const hasAgent = useAgentStore.getState().sessions.length > 0;
            usePillsStore.getState().toggleExpanded(hasMedia, hasFocus, hasAgent);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenToggle = fn;
            })
            .catch(() => {});

        listen("island://open-settings", () => {
            setTrayMenu(null);
            externalOpenGraceUntilRef.current = Date.now() + 2500;
            usePillsStore.getState().openSettings();
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenOpenSettings = fn;
            })
            .catch(() => {});

        listen<TrayMenuState>("tray://context-menu", (event) => {
            setTrayMenu(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenTrayMenu = fn;
            })
            .catch(() => {});

        listen("tray://context-menu-dismiss", () => {
            setTrayMenu(null);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenTrayDismiss = fn;
            })
            .catch(() => {});

        listen("island://cursor-outside", () => {
            const store = usePillsStore.getState();
            if (store.isRecordingShortcut) return;
            if (Date.now() < externalOpenGraceUntilRef.current) return;
            store.collapse();
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenOutside = fn;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlistenTheme?.();
            unlistenSettings?.();
            unlistenAnchor?.();
            unlistenToggle?.();
            unlistenOpenSettings?.();
            unlistenOutside?.();
            unlistenTrayMenu?.();
            unlistenTrayDismiss?.();
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        let unlistenDragDrop: (() => void) | undefined;

        try {
            const win = getCurrentWebviewWindow();
            win.onDragDropEvent((event) => {
                const payload = event.payload;
                if (payload.type === "enter" || payload.type === "over") {
                    useShelfStore.getState().setDragOver(true);
                    usePillsStore.getState().openModule("shelf");
                } else if (payload.type === "drop") {
                    useShelfStore.getState().setDragOver(false);
                    void useShelfStore.getState().addPaths(payload.paths);
                    usePillsStore.getState().openModule("shelf");
                    setNotchPulse((n) => n + 1);
                } else {
                    useShelfStore.getState().setDragOver(false);
                }
            })
                .then((fn) => {
                    if (cancelled) fn();
                    else unlistenDragDrop = fn;
                })
                .catch(() => {});
        } catch {}

        return () => {
            cancelled = true;
            unlistenDragDrop?.();
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const store = usePillsStore.getState();
            if (e.key === "Escape" && !store.isRecordingShortcut) {
                setTrayMenu(null);
                store.collapse();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const handleAnchorChange = useCallback((nextAnchor: AnchorPosition) => {
        usePillsStore.getState().setAnchor(nextAnchor);
        invoke("window_set_anchor", { anchor: nextAnchor }).catch(() => {});
    }, []);

    const handleHtmlDragEnter = useCallback((e: React.DragEvent<HTMLElement>) => {
        const types = Array.from(e.dataTransfer?.types ?? []);
        const hasPayload = types.includes("Files") || types.includes("text/plain") || types.includes("text/uri-list");
        if (!hasPayload) return;
        e.preventDefault();
        useShelfStore.getState().setDragOver(true);
        usePillsStore.getState().openModule("shelf");
    }, []);

    const handleHtmlDragOver = useCallback((e: React.DragEvent<HTMLElement>) => {
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (types.includes("text/plain") || types.includes("text/uri-list")) {
            e.preventDefault();
        }
    }, []);

    const handleHtmlDrop = useCallback((e: React.DragEvent<HTMLElement>) => {
        useShelfStore.getState().setDragOver(false);
        const files = Array.from(e.dataTransfer?.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (imageFile) {
            e.preventDefault();
            void useShelfStore.getState().addImageBlob(imageFile);
            usePillsStore.getState().openModule("shelf");
            setNotchPulse((n) => n + 1);
            return;
        }
        const text = e.dataTransfer?.getData("text/plain") ?? "";
        if (text.trim()) {
            e.preventDefault();
            useShelfStore.getState().addTextSnippet(text);
            usePillsStore.getState().openModule("shelf");
            setNotchPulse((n) => n + 1);
        }
    }, []);

    const handleHtmlDragLeave = useCallback((e: React.DragEvent<HTMLElement>) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        useShelfStore.getState().setDragOver(false);
    }, []);

    useEffect(() => {
        let cancelled = false;
        let unlistenAgent: (() => void) | undefined;

        invoke<AgentStatePayload>("agent_get_state")
            .then((initial) => {
                if (!cancelled) useAgentStore.getState().applyState(initial);
            })
            .catch(() => {});

        listen<AgentStatePayload>("agent://state-changed", (event) => {
            useAgentStore.getState().applyState(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenAgent = fn;
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlistenAgent?.();
        };
    }, []);

    useEffect(() => {
        if (!agentAlert) return;
        setNotchPulse((n) => n + 1);
        setFocusAlertHighlight(true);

        const rimTimer = window.setTimeout(() => {
            setFocusAlertHighlight(false);
        }, 1600);

        const alertTimer = window.setTimeout(() => {
            clearAgentAlert();
        }, 3500);

        return () => {
            window.clearTimeout(rimTimer);
            window.clearTimeout(alertTimer);
        };
    }, [agentAlert, clearAgentAlert]);

    useEffect(() => {
        if (!focusCompletionAlert) return;
        setNotchPulse((n) => n + 1);
        setFocusAlertHighlight(true);

        const rimTimer = window.setTimeout(() => {
            setFocusAlertHighlight(false);
        }, 1600);

        const alertTimer = window.setTimeout(() => {
            clearFocusCompletionAlert();
        }, 3500);

        return () => {
            window.clearTimeout(rimTimer);
            window.clearTimeout(alertTimer);
        };
    }, [focusCompletionAlert, clearFocusCompletionAlert]);

    useEffect(() => {
        return () => {
            if (volumeHudTimerRef.current !== null) {
                window.clearTimeout(volumeHudTimerRef.current);
            }
        };
    }, []);

    const handleNotchWheel = useCallback(
        (e: React.WheelEvent<HTMLElement>) => {
            if (expanded && (isSettingsOpen || activeModule !== "media")) return;
            if (Math.abs(e.deltaY) < 1) return;
            e.preventDefault();

            const delta = e.deltaY < 0 ? 0.04 : -0.04;
            invoke<VolumeHudState>("audio_adjust_volume", { delta })
                .then((next) => {
                    setVolumeHud(next);
                    if (volumeHudTimerRef.current !== null) {
                        window.clearTimeout(volumeHudTimerRef.current);
                    }
                    volumeHudTimerRef.current = window.setTimeout(() => {
                        setVolumeHud(null);
                        volumeHudTimerRef.current = null;
                    }, 1250);
                })
                .catch(() => {});
        },
        [expanded, isSettingsOpen, activeModule],
    );

    const vertical = isVerticalAnchor(anchor);
    const hasActiveFocus = focusStatus !== "idle";
    const activeAgentSession = agentSessions[0] ?? null;
    const isAgentLive =
        activeAgentSession !== null &&
        (activeAgentSession.state === "thinking" ||
            activeAgentSession.state === "working" ||
            activeAgentSession.state === "waiting");
    const showMediaCompact = mediaHasSession;
    const showFocusCompact = hasActiveFocus;
    const showAgentCompact = !showMediaCompact && !showFocusCompact && isAgentLive;
    const hasTransientHud = Boolean(volumeHud || focusCompletionAlert || agentAlert || showAgentCompact);

    const collapsedDims = getUnifiedNotchDimensions(
        anchor,
        false,
        false,
        showMediaCompact,
        showFocusCompact,
        hasTransientHud,
        activeModule,
        viewport.h,
    );
    const dims = getUnifiedNotchDimensions(
        anchor,
        expanded,
        isSettingsOpen,
        showMediaCompact,
        showFocusCompact,
        hasTransientHud,
        activeModule,
        viewport.h,
    );

    const showMediaBackdrop =
        Boolean(mediaThumbnail && mediaHasSession) &&
        !isSettingsOpen &&
        (!expanded || activeModule === "media") &&
        !volumeHud &&
        !focusCompletionAlert &&
        !agentAlert;

    const backdropLayout = getDirectionalBackdropLayout(anchor, theme);

    const collapsedMode = volumeHud
        ? "volume"
        : focusCompletionAlert
          ? "focus-alert"
          : agentAlert
            ? "agent-alert"
            : showMediaCompact && showFocusCompact
              ? "duo"
              : showMediaCompact
                ? "media"
                : showFocusCompact
                  ? "focus"
                  : showAgentCompact
                    ? "agent"
                    : "idle";

    useEffect(() => {
        const prev = prevCollapsedModeRef.current;
        prevCollapsedModeRef.current = collapsedMode;
        if (prev === collapsedMode || expanded || !collapsedInnerRef.current) return;

        const reduced = prefersReducedMotion();
        gsap.fromTo(
            collapsedInnerRef.current,
            { autoAlpha: 0, scale: reduced ? 1 : 0.97 },
            {
                autoAlpha: 1,
                scale: 1,
                clearProps: "transform",
                duration: motionDuration(0.14),
                ease: ISLAND_MOTION.tabContent.ease,
                overwrite: "auto",
            },
        );
    }, [collapsedMode, expanded]);

    useEffect(() => {
        const showTabs = expanded && !isSettingsOpen && !(volumeHud && activeModule === "media");
        if (!showTabs) {
            navInitRef.current = false;
            return;
        }
        const ind = navIndicatorRef.current;
        const btn = navBtnRefs.current[activeModule];
        if (!ind || !btn) return;

        if (!navInitRef.current) {
            gsap.set(ind, { x: btn.offsetLeft, width: btn.offsetWidth, scaleX: 1, scaleY: 1, autoAlpha: 1 });
            navInitRef.current = true;
            return;
        }
        navIndicatorTlRef.current?.kill();
        navIndicatorTlRef.current = animateSlidingIndicator(ind, btn.offsetLeft, btn.offsetWidth, 1);
    }, [activeModule, expanded, isSettingsOpen, volumeHud]);

    if (!hydrated) {
        return <main className="relative h-full w-full overflow-hidden select-none" />;
    }

    const collapsedContent = (() => {
        if (volumeHud) {
            return <CompactVolumeHud vertical={vertical} volume={volumeHud} />;
        }
        if (focusCompletionAlert) {
            return <CompactFocusAlert vertical={vertical} kind={focusCompletionAlert.kind} />;
        }
        if (agentAlert) {
            return (
                <CompactAgent
                    vertical={vertical}
                    session={{
                        id: String(agentAlert.id),
                        agent: agentAlert.agent,
                        project: "",
                        state: agentAlert.kind,
                        detail: agentAlert.detail,
                        startedAtMs: agentAlert.id,
                        updatedAtMs: agentAlert.id,
                        recentSteps: [],
                    }}
                />
            );
        }
        if (showMediaCompact && showFocusCompact) {
            return <CompactDuo vertical={vertical} anchor={anchor} />;
        }
        if (showMediaCompact) {
            return <CompactMedia vertical={vertical} anchor={anchor} />;
        }
        if (showFocusCompact) {
            return <CompactFocus vertical={vertical} />;
        }
        if (showAgentCompact && activeAgentSession) {
            return <CompactAgent vertical={vertical} session={activeAgentSession} />;
        }
        return <IdleNotchPill vertical={vertical} hasShelfItems={shelfItemCount > 0} />;
    })();

    const handleExpand = () => {
        if (focusCompletionAlert) {
            clearFocusCompletionAlert();
            usePillsStore.getState().openModule("focus");
            return;
        }
        if (agentAlert) {
            clearAgentAlert();
            usePillsStore.getState().openModule("agent");
            return;
        }
        expandContextual(mediaHasSession, hasActiveFocus, isAgentLive);
    };

    return (
        <main
            className="relative h-full w-full overflow-hidden select-none"
            onDragEnter={handleHtmlDragEnter}
            onDragOver={handleHtmlDragOver}
            onDrop={handleHtmlDrop}
            onDragLeave={handleHtmlDragLeave}
            onWheel={handleNotchWheel}
        >
            <NotchShell
                id="notch"
                anchor={anchor}
                expanded={expanded}
                width={dims.width}
                height={dims.height}
                collapsedWidth={collapsedDims.width}
                collapsedHeight={collapsedDims.height}
                preventAutoCollapse={isRecordingShortcut}
                highlightBorder={isShelfDragOver || focusAlertHighlight}
                pulseKey={notchPulse}
                onExpand={handleExpand}
                onCollapse={collapse}
                onAnchorChange={handleAnchorChange}
                onRectChange={handleRectChange}
                backdrop={
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 z-0 transition-opacity"
                        style={{
                            opacity: showMediaBackdrop ? 1 : 0,
                            transitionDuration: "var(--dur-smooth)",
                            transitionTimingFunction: "var(--ease-settle)",
                        }}
                    >
                        {mediaThumbnail && (
                            <div
                                className={backdropLayout.imageClass}
                                style={{
                                    WebkitMaskImage: backdropLayout.mask,
                                    maskImage: backdropLayout.mask,
                                }}
                            >
                                <CrossfadeImage
                                    src={mediaThumbnail}
                                    className="h-full w-full"
                                    imgStyle={{
                                        opacity: !expanded ? 0.24 : theme === "crystal" ? 0.2 : 0.26,
                                    }}
                                />
                            </div>
                        )}
                        <div className="absolute inset-0" style={{ background: backdropLayout.scrim }} />
                    </div>
                }
                collapsedContent={
                    <div ref={collapsedInnerRef} className="h-full w-full">
                        {collapsedContent}
                    </div>
                }
                expandedContent={
                    <div className="flex h-full w-full flex-col">
                        <div data-layer="header" className="mb-2 flex h-7 shrink-0 items-center justify-between gap-2">
                            {isSettingsOpen ? (
                                <span
                                    className="px-1 text-[11px] leading-none font-semibold tracking-[0.01em]"
                                    style={{ color: "var(--ink-secondary)" }}
                                >
                                    Configurações
                                </span>
                            ) : volumeHud && activeModule === "media" ? (
                                <div className="flex flex-1 items-center gap-2 pr-3">
                                    {(() => {
                                        const pct = Math.round(volumeHud.level * 100);
                                        const volumeIcon =
                                            volumeHud.muted || pct === 0
                                                ? VolumeMute02Icon
                                                : pct < 50
                                                  ? VolumeLowIcon
                                                  : VolumeHighIcon;
                                        return (
                                            <>
                                                <HugeiconsIcon
                                                    icon={volumeIcon}
                                                    size={14}
                                                    strokeWidth={1.85}
                                                    className="shrink-0"
                                                    style={{
                                                        color: volumeHud.muted
                                                            ? "var(--ink-tertiary)"
                                                            : "var(--ink-primary)",
                                                    }}
                                                />
                                                <div
                                                    className="relative h-1.5 flex-1 overflow-hidden rounded-full"
                                                    style={{ background: "var(--surface-control)" }}
                                                >
                                                    <div
                                                        className="absolute inset-y-0 left-0 h-full w-full rounded-full"
                                                        style={{
                                                            background: "var(--ink-primary)",
                                                            opacity: volumeHud.muted ? 0.35 : 0.9,
                                                            transformOrigin: "left center",
                                                            transform: `scaleX(${Math.max(0.04, volumeHud.level).toFixed(4)})`,
                                                            transition: "transform var(--dur-micro) var(--ease-snap)",
                                                        }}
                                                    />
                                                </div>
                                                <span
                                                    className="w-7 shrink-0 text-right tabular-nums text-[11px] leading-none font-medium"
                                                    style={{ color: "var(--ink-secondary)" }}
                                                >
                                                    {pct}%
                                                </span>
                                            </>
                                        );
                                    })()}
                                </div>
                            ) : (
                                <div
                                    role="tablist"
                                    aria-label="Módulos do FlowNotch"
                                    data-no-window-drag
                                    onKeyDown={(e) => {
                                        const idx = MODULE_ORDER.indexOf(activeModule);
                                        let nextIdx: number | null = null;
                                        if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODULE_ORDER.length;
                                        else if (e.key === "ArrowLeft")
                                            nextIdx = (idx - 1 + MODULE_ORDER.length) % MODULE_ORDER.length;
                                        else if (e.key === "Home") nextIdx = 0;
                                        else if (e.key === "End") nextIdx = MODULE_ORDER.length - 1;

                                        if (nextIdx !== null) {
                                            e.preventDefault();
                                            const nextId = MODULE_ORDER[nextIdx];
                                            setActiveModule(nextId);
                                            navBtnRefs.current[nextId]?.focus();
                                        }
                                    }}
                                    className="relative flex items-center gap-0.5"
                                >
                                    <span
                                        ref={navIndicatorRef}
                                        aria-hidden="true"
                                        className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full"
                                        style={{
                                            background: "var(--surface-control-active)",
                                            willChange: "transform, width",
                                        }}
                                    />
                                    {MODULE_ORDER.map((id) => {
                                        const meta = MODULE_META[id];
                                        const Icon = meta.icon;
                                        const isActive = activeModule === id;
                                        const showFocusPill = hasActiveFocus && activeModule !== "focus";
                                        const showAgentPill = !showFocusPill && isAgentLive && activeModule !== "agent";
                                        const hasLiveDot =
                                            !isActive &&
                                            ((id === "focus" && hasActiveFocus && !showFocusPill) ||
                                                (id === "shelf" && shelfItemCount > 0) ||
                                                (id === "media" && mediaHasSession) ||
                                                (id === "agent" && isAgentLive && !showAgentPill));

                                        return (
                                            <button
                                                key={id}
                                                ref={(el) => {
                                                    navBtnRefs.current[id] = el;
                                                }}
                                                type="button"
                                                role="tab"
                                                tabIndex={isActive ? 0 : -1}
                                                aria-selected={isActive}
                                                aria-label={hasLiveDot ? `${meta.label} (ativo)` : meta.label}
                                                title={meta.label}
                                                onClick={() => setActiveModule(id)}
                                                className="relative z-10 flex h-7 w-8 cursor-pointer items-center justify-center rounded-full transition-[color,transform] outline-none hover:text-(--ink-primary) active:scale-[0.93]"
                                                style={{
                                                    color: isActive ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                                    transitionDuration: "var(--dur-micro)",
                                                    transitionTimingFunction: "var(--ease-snap)",
                                                }}
                                            >
                                                <HugeiconsIcon icon={Icon} size={15} strokeWidth={isActive ? 2 : 1.7} />
                                                {hasLiveDot && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="absolute top-1 right-1.5 h-1 w-1 rounded-full"
                                                        style={{ background: "var(--ink-primary)", opacity: 0.72 }}
                                                    />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="flex shrink-0 items-center gap-1.5">
                                {!isSettingsOpen &&
                                    !(volumeHud && activeModule === "media") &&
                                    (hasActiveFocus && activeModule !== "focus" ? (
                                        <button
                                            type="button"
                                            data-no-window-drag
                                            onClick={() => setActiveModule("focus")}
                                            title="Ir para Foco em andamento"
                                            className="flex h-6.5 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] leading-none font-medium tabular-nums transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.95]"
                                            style={{
                                                background: "var(--surface-control)",
                                                color: "var(--ink-primary)",
                                                transitionDuration: "var(--dur-micro)",
                                                transitionTimingFunction: "var(--ease-snap)",
                                            }}
                                        >
                                            <HugeiconsIcon
                                                icon={Timer02Icon}
                                                size={12}
                                                strokeWidth={1.85}
                                                style={{
                                                    color: isFocusRunning
                                                        ? "var(--ink-primary)"
                                                        : "var(--ink-tertiary)",
                                                }}
                                            />
                                            {formatTimeMs(focusRemainingMs)}
                                        </button>
                                    ) : isAgentLive && activeModule !== "agent" && activeAgentSession ? (
                                        <button
                                            type="button"
                                            data-no-window-drag
                                            onClick={() => setActiveModule("agent")}
                                            title={`Ir para ${activeAgentSession.agent}`}
                                            className="flex h-6.5 max-w-28 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] leading-none font-medium transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.95]"
                                            style={{
                                                background: "var(--surface-control)",
                                                color: "var(--ink-primary)",
                                                transitionDuration: "var(--dur-micro)",
                                                transitionTimingFunction: "var(--ease-snap)",
                                            }}
                                        >
                                            <HugeiconsIcon
                                                icon={SparklesIcon}
                                                size={12}
                                                strokeWidth={1.85}
                                                className="shrink-0"
                                                style={{ color: "var(--ink-secondary)" }}
                                            />
                                            <span className="truncate">{activeAgentSession.agent}</span>
                                        </button>
                                    ) : null)}

                                <button
                                    type="button"
                                    onClick={toggleSettings}
                                    aria-label={isSettingsOpen ? "Fechar configurações" : "Abrir configurações"}
                                    aria-pressed={isSettingsOpen}
                                    title={isSettingsOpen ? "Voltar" : "Configurações"}
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.92]"
                                    style={{
                                        background: isSettingsOpen ? "var(--surface-control-active)" : "transparent",
                                        color: isSettingsOpen ? "var(--ink-primary)" : "var(--ink-secondary)",
                                        transitionDuration: "var(--dur-micro)",
                                        transitionTimingFunction: "var(--ease-snap)",
                                    }}
                                >
                                    <HugeiconsIcon
                                        icon={Settings01Icon}
                                        size={15}
                                        strokeWidth={1.8}
                                        className="transition-transform"
                                        style={{
                                            transform: isSettingsOpen ? "rotate(45deg)" : "rotate(0deg)",
                                            transitionDuration: "var(--dur-base)",
                                            transitionTimingFunction: "var(--ease-morph)",
                                        }}
                                    />
                                </button>
                            </div>
                        </div>

                        <div ref={moduleContentRef} className="min-h-0 flex-1">
                            {isSettingsOpen ? (
                                <SettingsModule />
                            ) : activeModule === "shelf" ? (
                                <ShelfModule />
                            ) : activeModule === "focus" ? (
                                <FocusModule />
                            ) : activeModule === "agent" ? (
                                <AgentModule />
                            ) : (
                                <MediaModule />
                            )}
                        </div>
                    </div>
                }
            />

            {trayMenuRect && (
                <TrayContextMenu
                    rect={trayMenuRect}
                    onOpenSettings={() => {
                        externalOpenGraceUntilRef.current = Date.now() + 2500;
                        usePillsStore.getState().openSettings();
                    }}
                    onClose={() => setTrayMenu(null)}
                />
            )}
        </main>
    );
}
