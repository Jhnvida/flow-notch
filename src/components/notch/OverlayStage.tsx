import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { FolderOpen, Music, Settings, Timer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusStore } from "../../stores/useFocusStore";
import { type MediaPayload, useMediaStore } from "../../stores/useMediaStore";
import {
    getPillDimensions,
    isVerticalAnchor,
    type PillId,
    type PillsSettings,
    usePillsStore,
} from "../../stores/usePillsStore";
import { useShelfStore } from "../../stores/useShelfStore";
import { ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { AnchorPosition } from "../../types";
import { CompactFocus } from "../modules/focus/CompactFocus";
import { FocusModule } from "../modules/focus/FocusModule";
import { CompactMedia } from "../modules/media/CompactMedia";
import { MediaModule } from "../modules/media/MediaModule";
import { SettingsModule } from "../modules/settings/SettingsModule";
import { ShelfModule } from "../modules/shelf/ShelfModule";
import { CrossfadeImage } from "../ui/CrossfadeImage";
import { getNotchBoxDimensions, type LogicalRect, NotchShell } from "./NotchShell";
import { computeTrayMenuRect, TrayContextMenu, type TrayMenuState } from "./TrayContextMenu";

const CLUSTER_GAP = 3;
const PILL_ORDER: PillId[] = ["media", "shelf", "focus"];

interface PillSlot {
    x: number;
    y: number;
    visualAnchor: AnchorPosition;
    earStart: boolean;
    earEnd: boolean;
}

function resolveVisualAnchor(anchor: AnchorPosition, indexInCluster: number): AnchorPosition {
    if (indexInCluster === 0) return anchor;
    if (anchor === "top-left" || anchor === "top-right") return "top-center";
    if (anchor === "bottom-left" || anchor === "bottom-right") return "bottom-center";
    return anchor;
}

function resolveClusterEars(
    anchor: AnchorPosition,
    index: number,
    total: number,
): { earStart: boolean; earEnd: boolean } {
    if (total <= 1) return { earStart: true, earEnd: true };

    if (anchor === "top-right" || anchor === "bottom-right") {
        return {
            earStart: index === total - 1,
            earEnd: index === 0,
        };
    }

    return {
        earStart: index === 0,
        earEnd: index === total - 1,
    };
}

function computeClusterSlots(
    configs: PillsSettings,
    dimsById: Record<PillId, { width: number; height: number }>,
    viewportW: number,
    viewportH: number,
): Record<PillId, PillSlot> {
    const groups = new Map<AnchorPosition, PillId[]>();
    for (const id of PILL_ORDER) {
        if (!configs[id].enabled) continue;
        const a = configs[id].anchor;
        const list = groups.get(a) ?? [];
        list.push(id);
        groups.set(a, list);
    }

    const result: Partial<Record<PillId, PillSlot>> = {};

    for (const [anchor, ids] of groups.entries()) {
        const items = ids.map((id, idx) => {
            const visualAnchor = resolveVisualAnchor(anchor, idx);
            const { earStart, earEnd } = resolveClusterEars(anchor, idx, ids.length);
            const { width, height } = dimsById[id];
            const { boxW, boxH } = getNotchBoxDimensions(visualAnchor, width, height, false, earStart, earEnd);
            return { id, visualAnchor, earStart, earEnd, boxW, boxH };
        });

        if (anchor === "center-left" || anchor === "center-right") {
            const totalH = items.reduce((acc, it) => acc + it.boxH, 0) + Math.max(0, items.length - 1) * CLUSTER_GAP;
            let cursorY = Math.round(Math.max(0, (viewportH - totalH) / 2));
            for (const it of items) {
                const x = anchor === "center-left" ? 0 : Math.round(Math.max(0, viewportW - it.boxW));
                result[it.id] = {
                    x,
                    y: Math.round(cursorY),
                    visualAnchor: it.visualAnchor,
                    earStart: it.earStart,
                    earEnd: it.earEnd,
                };
                cursorY += it.boxH + CLUSTER_GAP;
            }
        } else if (anchor === "top-left" || anchor === "bottom-left") {
            let cursorX = 0;
            for (const it of items) {
                const y = anchor.startsWith("top-") ? 0 : Math.round(Math.max(0, viewportH - it.boxH));
                result[it.id] = {
                    x: Math.round(cursorX),
                    y,
                    visualAnchor: it.visualAnchor,
                    earStart: it.earStart,
                    earEnd: it.earEnd,
                };
                cursorX += it.boxW + CLUSTER_GAP;
            }
        } else if (anchor === "top-right" || anchor === "bottom-right") {
            let cursorRight = viewportW;
            for (const it of items) {
                const x = Math.round(Math.max(0, cursorRight - it.boxW));
                const y = anchor.startsWith("top-") ? 0 : Math.round(Math.max(0, viewportH - it.boxH));
                result[it.id] = {
                    x,
                    y,
                    visualAnchor: it.visualAnchor,
                    earStart: it.earStart,
                    earEnd: it.earEnd,
                };
                cursorRight = x - CLUSTER_GAP;
            }
        } else {
            const totalW = items.reduce((acc, it) => acc + it.boxW, 0) + Math.max(0, items.length - 1) * CLUSTER_GAP;
            let cursorX = Math.round(Math.max(0, (viewportW - totalW) / 2));
            for (const it of items) {
                const y = anchor.startsWith("top-") ? 0 : Math.round(Math.max(0, viewportH - it.boxH));
                result[it.id] = {
                    x: Math.round(cursorX),
                    y,
                    visualAnchor: it.visualAnchor,
                    earStart: it.earStart,
                    earEnd: it.earEnd,
                };
                cursorX += it.boxW + CLUSTER_GAP;
            }
        }
    }

    return result as Record<PillId, PillSlot>;
}

function CompactShelf({ vertical }: { vertical: boolean }) {
    const count = useShelfStore((s) => s.items.length);

    return (
        <div className="relative flex h-full w-full items-center justify-center">
            <FolderOpen
                size={13.5}
                strokeWidth={1.7}
                style={{
                    color: count > 0 ? "var(--ink-primary)" : "var(--ink-tertiary)",
                    opacity: count > 0 ? 0.92 : 0.65,
                    transform: vertical ? "rotate(90deg)" : undefined,
                }}
            />
            {count > 0 && (
                <span
                    aria-hidden="true"
                    className="absolute h-1.5 w-1.5 rounded-full"
                    style={{
                        top: vertical ? "calc(50% - 11px)" : "calc(50% - 7px)",
                        right: vertical ? "calc(50% - 7px)" : "calc(50% - 11px)",
                        background: "var(--ink-primary)",
                    }}
                />
            )}
        </div>
    );
}

function IdleMediaPill({ vertical }: { vertical: boolean }) {
    return (
        <div className="flex h-full w-full items-center justify-center">
            <Music
                size={13.5}
                strokeWidth={1.7}
                style={{
                    color: "var(--ink-tertiary)",
                    opacity: 0.65,
                    transform: vertical ? "rotate(90deg)" : undefined,
                }}
            />
        </div>
    );
}

function IdleFocusPill({ vertical }: { vertical: boolean }) {
    return (
        <div className="flex h-full w-full items-center justify-center">
            <Timer
                size={13.5}
                strokeWidth={1.7}
                style={{
                    color: "var(--ink-tertiary)",
                    opacity: 0.65,
                    transform: vertical ? "rotate(90deg)" : undefined,
                }}
            />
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
    const configs = usePillsStore((s) => s.configs);
    const expanded = usePillsStore((s) => s.expanded);
    const isSettingsOpen = usePillsStore((s) => s.isSettingsOpen);
    const isRecordingShortcut = usePillsStore((s) => s.isRecordingShortcut);
    const theme = usePillsStore((s) => s.theme);

    const expandPill = usePillsStore((s) => s.expandPill);
    const collapsePill = usePillsStore((s) => s.collapsePill);
    const toggleSettings = usePillsStore((s) => s.toggleSettings);

    const isFocusRunning = useFocusStore((s) => s.status === "running");
    const focusStatus = useFocusStore((s) => s.status);
    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaThumbnail = useMediaStore((s) => s.thumbnail);
    const isShelfDragOver = useShelfStore((s) => s.isDragOver);

    const rectsMapRef = useRef<Partial<Record<PillId, LogicalRect>>>({});
    const trayMenuRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
    const externalOpenGraceUntilRef = useRef(0);
    const mediaContentRef = useRef<HTMLDivElement>(null);
    const prevSettingsOpenRef = useRef(isSettingsOpen);
    const [shelfDropPulse, setShelfDropPulse] = useState(0);
    const [trayMenu, setTrayMenu] = useState<TrayMenuState | null>(null);
    const [hydrated, setHydrated] = useState(false);
    const [viewport, setViewport] = useState(() => ({
        w: window.innerWidth,
        h: window.innerHeight,
    }));

    useEffect(() => {
        const prev = prevSettingsOpenRef.current;
        prevSettingsOpenRef.current = isSettingsOpen;
        if (prev === isSettingsOpen || !expanded.media || !mediaContentRef.current) return;

        const reduced = prefersReducedMotion();
        const dir = isSettingsOpen ? 1 : -1;
        gsap.fromTo(
            mediaContentRef.current,
            {
                autoAlpha: 0,
                x: reduced ? 0 : dir * 6,
                y: reduced ? 0 : 2,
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
    }, [isSettingsOpen, expanded.media]);

    useEffect(() => {
        const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    const syncRectsToRust = useCallback(() => {
        const activeConfigs = usePillsStore.getState().configs;
        const list: { id: string; x: number; y: number; width: number; height: number }[] = [];
        for (const id of ["media", "shelf", "focus"] as PillId[]) {
            if (!activeConfigs[id].enabled) continue;
            const r = rectsMapRef.current[id];
            if (r) list.push(r);
        }
        if (trayMenuRectRef.current) {
            list.push({ id: "tray-menu", ...trayMenuRectRef.current });
        }
        invoke("set_pill_rects", { rects: list }).catch(() => {});
    }, []);

    const handleRectChange = useCallback(
        (rect: LogicalRect) => {
            rectsMapRef.current[rect.id] = rect;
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
        syncRectsToRust();
    }, [configs.media.enabled, configs.shelf.enabled, configs.focus.enabled, syncRectsToRust]);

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
        let unlistenToggle: (() => void) | undefined;
        let unlistenOpenSettings: (() => void) | undefined;
        let unlistenOutside: (() => void) | undefined;
        let unlistenTrayMenu: (() => void) | undefined;
        let unlistenTrayDismiss: (() => void) | undefined;

        Promise.all([
            invoke<{ pills?: PillsSettings; opacity?: number }>("settings_get").catch(() => null),
            invoke<string>("settings_get_effective_theme").catch(() => null),
        ])
            .then(([cfg, resolvedTheme]) => {
                if (cancelled) return;
                if (cfg?.pills) {
                    usePillsStore.getState().setConfigs(cfg.pills);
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

        listen<{ pills?: PillsSettings; opacity?: number }>("settings://changed", (event) => {
            if (event.payload?.pills) {
                usePillsStore.getState().setConfigs(event.payload.pills);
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

        listen("island://toggle-expand", () => {
            usePillsStore.getState().toggleMediaPill();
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
            store.collapseAll();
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
                    usePillsStore.getState().expandPill("shelf");
                } else if (payload.type === "drop") {
                    useShelfStore.getState().setDragOver(false);
                    void useShelfStore.getState().addPaths(payload.paths);
                    usePillsStore.getState().expandPill("shelf");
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
                store.collapseAll();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    const handleAnchorChange = useCallback((pillId: PillId, anchor: AnchorPosition) => {
        usePillsStore.getState().setPillAnchor(pillId, anchor);
        invoke("pill_set_anchor", { pillId, anchor }).catch(() => {});
    }, []);

    const mediaVertical = isVerticalAnchor(configs.media.anchor);
    const mediaCollapsedDims = getPillDimensions("media", false, configs.media.anchor, false, mediaHasSession);
    const mediaDims = getPillDimensions("media", expanded.media, configs.media.anchor, isSettingsOpen, mediaHasSession);

    const shelfVertical = isVerticalAnchor(configs.shelf.anchor);
    const shelfCollapsedDims = getPillDimensions("shelf", false, configs.shelf.anchor, false);
    const shelfDims = getPillDimensions("shelf", expanded.shelf, configs.shelf.anchor, false);

    const focusVertical = isVerticalAnchor(configs.focus.anchor);
    const focusCollapsedDims = getPillDimensions("focus", false, configs.focus.anchor, false);
    const focusDims = getPillDimensions("focus", expanded.focus, configs.focus.anchor, false);

    const clusterSlots = useMemo(
        () =>
            computeClusterSlots(
                configs,
                {
                    media: mediaDims,
                    shelf: shelfDims,
                    focus: focusDims,
                },
                viewport.w,
                viewport.h,
            ),
        [configs, mediaDims, shelfDims, focusDims, viewport.w, viewport.h],
    );

    const showMediaBackdrop = Boolean(mediaHasSession && mediaThumbnail) && !isSettingsOpen;
    const mediaBackdropLayout = getDirectionalBackdropLayout(configs.media.anchor, theme);

    if (!hydrated) {
        return <main className="relative h-full w-full overflow-hidden select-none" />;
    }

    return (
        <main className="relative h-full w-full overflow-hidden select-none">
            {configs.media.enabled && (
                <NotchShell
                    id="media"
                    anchor={configs.media.anchor}
                    visualAnchor={clusterSlots.media?.visualAnchor}
                    earStart={clusterSlots.media?.earStart}
                    earEnd={clusterSlots.media?.earEnd}
                    positionOverride={clusterSlots.media}
                    expanded={expanded.media}
                    width={mediaDims.width}
                    height={mediaDims.height}
                    collapsedWidth={mediaCollapsedDims.width}
                    collapsedHeight={mediaCollapsedDims.height}
                    preventAutoCollapse={isRecordingShortcut}
                    onExpand={() => expandPill("media")}
                    onCollapse={() => collapsePill("media")}
                    onAnchorChange={(a) => handleAnchorChange("media", a)}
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
                                    className={mediaBackdropLayout.imageClass}
                                    style={{
                                        WebkitMaskImage: mediaBackdropLayout.mask,
                                        maskImage: mediaBackdropLayout.mask,
                                    }}
                                >
                                    <CrossfadeImage
                                        src={mediaThumbnail}
                                        className="h-full w-full"
                                        imgStyle={{
                                            opacity: !expanded.media ? 0.3 : theme === "crystal" ? 0.4 : 0.58,
                                        }}
                                    />
                                </div>
                            )}
                            <div className="absolute inset-0" style={{ background: mediaBackdropLayout.scrim }} />
                        </div>
                    }
                    collapsedContent={
                        mediaHasSession ? (
                            <CompactMedia vertical={mediaVertical} anchor={configs.media.anchor} />
                        ) : (
                            <IdleMediaPill vertical={mediaVertical} />
                        )
                    }
                    expandedContent={
                        <div className="flex h-full w-full flex-col">
                            <div data-layer="header" className="mb-2 flex h-6 shrink-0 items-center justify-between">
                                <span
                                    className="text-[11px] leading-none font-semibold tracking-[0.01em]"
                                    style={{ color: "var(--ink-secondary)" }}
                                >
                                    {isSettingsOpen ? "Configurações" : "Mídia"}
                                </span>
                                <button
                                    type="button"
                                    onClick={toggleSettings}
                                    aria-label={isSettingsOpen ? "Voltar para mídia" : "Abrir configurações"}
                                    aria-pressed={isSettingsOpen}
                                    title={isSettingsOpen ? "Voltar para mídia" : "Configurações"}
                                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform] outline-none hover:bg-(--surface-hover) active:scale-[0.92]"
                                    style={{
                                        background: isSettingsOpen ? "var(--surface-elevated)" : "transparent",
                                        color: isSettingsOpen ? "var(--ink-primary)" : "var(--ink-secondary)",
                                        transitionDuration: "var(--dur-micro)",
                                        transitionTimingFunction: "var(--ease-snap)",
                                    }}
                                >
                                    <Settings
                                        size={14}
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
                            <div ref={mediaContentRef} className="min-h-0 flex-1">
                                {isSettingsOpen ? <SettingsModule /> : <MediaModule />}
                            </div>
                        </div>
                    }
                />
            )}

            {configs.shelf.enabled && (
                <NotchShell
                    id="shelf"
                    anchor={configs.shelf.anchor}
                    visualAnchor={clusterSlots.shelf?.visualAnchor}
                    earStart={clusterSlots.shelf?.earStart}
                    earEnd={clusterSlots.shelf?.earEnd}
                    positionOverride={clusterSlots.shelf}
                    expanded={expanded.shelf}
                    width={shelfDims.width}
                    height={shelfDims.height}
                    collapsedWidth={shelfCollapsedDims.width}
                    collapsedHeight={shelfCollapsedDims.height}
                    highlightBorder={isShelfDragOver}
                    pulseKey={shelfDropPulse}
                    onExpand={() => expandPill("shelf")}
                    onCollapse={() => collapsePill("shelf")}
                    onAnchorChange={(a) => handleAnchorChange("shelf", a)}
                    onRectChange={handleRectChange}
                    collapsedContent={<CompactShelf vertical={shelfVertical} />}
                    expandedContent={
                        <div className="flex h-full w-full flex-col">
                            <div data-layer="header" className="mb-2 flex h-5 shrink-0 items-center justify-between">
                                <span
                                    className="text-[11px] leading-none font-semibold tracking-[0.01em]"
                                    style={{ color: "var(--ink-secondary)" }}
                                >
                                    Arquivos
                                </span>
                            </div>
                            <div className="min-h-0 flex-1">
                                <ShelfModule />
                            </div>
                        </div>
                    }
                />
            )}

            {configs.focus.enabled && (
                <NotchShell
                    id="focus"
                    anchor={configs.focus.anchor}
                    visualAnchor={clusterSlots.focus?.visualAnchor}
                    earStart={clusterSlots.focus?.earStart}
                    earEnd={clusterSlots.focus?.earEnd}
                    positionOverride={clusterSlots.focus}
                    expanded={expanded.focus}
                    width={focusDims.width}
                    height={focusDims.height}
                    collapsedWidth={focusCollapsedDims.width}
                    collapsedHeight={focusCollapsedDims.height}
                    onExpand={() => expandPill("focus")}
                    onCollapse={() => collapsePill("focus")}
                    onAnchorChange={(a) => handleAnchorChange("focus", a)}
                    onRectChange={handleRectChange}
                    collapsedContent={
                        focusStatus === "idle" ? (
                            <IdleFocusPill vertical={focusVertical} />
                        ) : (
                            <CompactFocus vertical={focusVertical} />
                        )
                    }
                    expandedContent={
                        <div className="flex h-full w-full flex-col">
                            <div data-layer="header" className="mb-2 flex h-5 shrink-0 items-center justify-between">
                                <span
                                    className="text-[11px] leading-none font-semibold tracking-[0.01em]"
                                    style={{ color: "var(--ink-secondary)" }}
                                >
                                    Foco
                                </span>
                            </div>
                            <div className="min-h-0 flex-1">
                                <FocusModule />
                            </div>
                        </div>
                    }
                />
            )}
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
