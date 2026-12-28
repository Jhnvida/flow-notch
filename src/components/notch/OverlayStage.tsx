import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { FolderOpen, Music, Settings, Timer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatTimeMs, useFocusStore } from "../../stores/useFocusStore";
import { type MediaPayload, useMediaStore } from "../../stores/useMediaStore";
import { getUnifiedNotchDimensions, isVerticalAnchor, type PillId, usePillsStore } from "../../stores/usePillsStore";
import { useShelfStore } from "../../stores/useShelfStore";
import { ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { AnchorPosition } from "../../types";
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

const MODULE_META: Record<PillId, { label: string; icon: typeof Music }> = {
    media: { label: "Mídia", icon: Music },
    shelf: { label: "Arquivos", icon: FolderOpen },
    focus: { label: "Foco", icon: Timer },
};

const MODULE_ORDER: readonly PillId[] = ["media", "shelf", "focus"];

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
            imageClass: "absolute inset-y-0 left-0 h-full w-[62%]",
            mask: "linear-gradient(to right, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 46%, rgba(0,0,0,0.14) 80%, transparent 100%)",
            scrim: `linear-gradient(90deg, rgba(${base},0.32) 0%, rgba(${base},0.16) 45%, rgba(${base},0.72) 100%)`,
        };
    }

    if (anchor === "center-right") {
        return {
            imageClass: "absolute inset-y-0 right-0 h-full w-[62%]",
            mask: "linear-gradient(to left, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 46%, rgba(0,0,0,0.14) 80%, transparent 100%)",
            scrim: `linear-gradient(270deg, rgba(${base},0.32) 0%, rgba(${base},0.16) 45%, rgba(${base},0.72) 100%)`,
        };
    }

    if (anchor.startsWith("bottom-")) {
        return {
            imageClass: "absolute inset-x-0 bottom-0 h-[72%] w-full",
            mask: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 48%, rgba(0,0,0,0.14) 82%, transparent 100%)",
            scrim: `linear-gradient(0deg, rgba(${base},0.35) 0%, rgba(${base},0.16) 48%, rgba(${base},0.76) 100%)`,
        };
    }

    return {
        imageClass: "absolute inset-x-0 top-0 h-[72%] w-full",
        mask: "linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.58) 48%, rgba(0,0,0,0.14) 82%, transparent 100%)",
        scrim: `linear-gradient(180deg, rgba(${base},0.35) 0%, rgba(${base},0.16) 48%, rgba(${base},0.76) 100%)`,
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
    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaThumbnail = useMediaStore((s) => s.thumbnail);
    const isShelfDragOver = useShelfStore((s) => s.isDragOver);
    const shelfItemCount = useShelfStore((s) => s.items.length);

    const notchRectRef = useRef<LogicalRect | null>(null);
    const trayMenuRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
    const externalOpenGraceUntilRef = useRef(0);
    const moduleContentRef = useRef<HTMLDivElement>(null);
    const prevViewKeyRef = useRef<string>(isSettingsOpen ? "settings" : activeModule);
    const [shelfDropPulse, setShelfDropPulse] = useState(0);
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
            if (key === "settings") return 3;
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
            usePillsStore.getState().toggleExpanded(hasMedia, hasFocus);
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
                    setShelfDropPulse((n) => n + 1);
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

    const handleHtmlDragLeave = useCallback((e: React.DragEvent<HTMLElement>) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        useShelfStore.getState().setDragOver(false);
    }, []);

    const vertical = isVerticalAnchor(anchor);
    const hasActiveFocus = focusStatus !== "idle";
    const showMediaCompact = mediaHasSession;
    const showFocusCompact = hasActiveFocus;

    const collapsedDims = getUnifiedNotchDimensions(anchor, false, false, showMediaCompact, showFocusCompact);
    const dims = getUnifiedNotchDimensions(anchor, expanded, isSettingsOpen, showMediaCompact, showFocusCompact);

    const showMediaBackdrop =
        Boolean(mediaThumbnail && mediaHasSession) && !isSettingsOpen && (!expanded || activeModule === "media");

    const backdropLayout = getDirectionalBackdropLayout(anchor, theme);

    if (!hydrated) {
        return <main className="relative h-full w-full overflow-hidden select-none" />;
    }

    const collapsedContent = (() => {
        if (showMediaCompact && showFocusCompact) {
            return <CompactDuo vertical={vertical} anchor={anchor} />;
        }
        if (showMediaCompact) {
            return <CompactMedia vertical={vertical} anchor={anchor} />;
        }
        if (showFocusCompact) {
            return <CompactFocus vertical={vertical} />;
        }
        return <IdleNotchPill vertical={vertical} hasShelfItems={shelfItemCount > 0} />;
    })();

    const handleExpand = () => {
        expandContextual(mediaHasSession, hasActiveFocus);
    };

    return (
        <main
            className="relative h-full w-full overflow-hidden select-none"
            onDragEnter={handleHtmlDragEnter}
            onDragLeave={handleHtmlDragLeave}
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
                highlightBorder={isShelfDragOver}
                pulseKey={shelfDropPulse}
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
                                        opacity: !expanded ? 0.3 : theme === "crystal" ? 0.4 : 0.58,
                                    }}
                                />
                            </div>
                        )}
                        <div className="absolute inset-0" style={{ background: backdropLayout.scrim }} />
                    </div>
                }
                collapsedContent={collapsedContent}
                expandedContent={
                    <div className="flex h-full w-full flex-col">
                        <div data-layer="header" className="mb-2 flex h-6 shrink-0 items-center justify-between">
                            {isSettingsOpen ? (
                                <span
                                    className="text-[11px] leading-none font-semibold tracking-[0.01em]"
                                    style={{ color: "var(--ink-secondary)" }}
                                >
                                    Configurações
                                </span>
                            ) : (
                                <div
                                    role="tablist"
                                    aria-label="Módulos do FlowNotch"
                                    data-no-window-drag
                                    className="flex items-center gap-0.5"
                                >
                                    {MODULE_ORDER.map((id) => {
                                        const meta = MODULE_META[id];
                                        const Icon = meta.icon;
                                        const isActive = activeModule === id;
                                        const hasLiveDot =
                                            !isActive &&
                                            ((id === "focus" && hasActiveFocus) ||
                                                (id === "shelf" && shelfItemCount > 0) ||
                                                (id === "media" && mediaHasSession));

                                        return (
                                            <button
                                                key={id}
                                                type="button"
                                                role="tab"
                                                aria-selected={isActive}
                                                aria-label={meta.label}
                                                title={meta.label}
                                                onClick={() => setActiveModule(id)}
                                                className="relative flex h-6 w-7 cursor-pointer items-center justify-center rounded-[6px] transition-[background-color,color,transform] outline-none hover:bg-(--surface-hover) active:scale-[0.93]"
                                                style={{
                                                    background: isActive ? "var(--surface-elevated)" : "transparent",
                                                    color: isActive ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                                    transitionDuration: "var(--dur-micro)",
                                                    transitionTimingFunction: "var(--ease-snap)",
                                                }}
                                            >
                                                <Icon size={13} strokeWidth={isActive ? 1.95 : 1.7} />
                                                {hasLiveDot && (
                                                    <span
                                                        aria-hidden="true"
                                                        className="absolute top-1 right-1 h-1 w-1 rounded-full"
                                                        style={{ background: "var(--ink-primary)", opacity: 0.78 }}
                                                    />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={toggleSettings}
                                aria-label={isSettingsOpen ? "Fechar configurações" : "Abrir configurações"}
                                aria-pressed={isSettingsOpen}
                                title={isSettingsOpen ? "Voltar" : "Configurações"}
                                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform] outline-none hover:bg-(--surface-hover) active:scale-[0.92]"
                                style={{
                                    background: isSettingsOpen ? "var(--surface-elevated)" : "transparent",
                                    color: isSettingsOpen ? "var(--ink-primary)" : "var(--ink-secondary)",
                                    transitionDuration: "var(--dur-micro)",
                                    transitionTimingFunction: "var(--ease-snap)",
                                }}
                            >
                                <Settings
                                    size={13.5}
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

                        <div ref={moduleContentRef} className="min-h-0 flex-1">
                            {isSettingsOpen ? (
                                <SettingsModule />
                            ) : activeModule === "shelf" ? (
                                <ShelfModule />
                            ) : activeModule === "focus" ? (
                                <FocusModule />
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
