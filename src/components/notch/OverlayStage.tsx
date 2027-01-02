import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFocusStore } from "../../stores/useFocusStore";
import { type MediaPayload, type MediaSessionSummary, useMediaStore } from "../../stores/useMediaStore";
import {
    getUnifiedNotchDimensions,
    isVerticalAnchor,
    type PillId,
    type ThemePreference,
    usePillsStore,
} from "../../stores/usePillsStore";
import { useShelfStore } from "../../stores/useShelfStore";
import { ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { AnchorPosition } from "../../types";
import { logIpcError } from "../../utils/ipc";
import { playFocusChime } from "../../utils/sound";
import { FocusModule } from "../modules/focus/FocusModule";
import { MediaModule } from "../modules/media/MediaModule";
import { SettingsModule } from "../modules/settings/SettingsModule";
import { ShelfModule } from "../modules/shelf/ShelfModule";
import { CrossfadeImage } from "../ui/CrossfadeImage";
import { CompactNotchView, type MicHudState, type VolumeHudState } from "./CompactNotchView";
import { MODULE_META, MODULE_ORDER, NotchHeader } from "./NotchHeader";
import { type LogicalRect, NotchShell } from "./NotchShell";
import { computeTrayMenuRect, TrayContextMenu, type TrayMenuState } from "./TrayContextMenu";

interface HydratedSettings {
    anchor?: AnchorPosition;
    opacity?: number;
    theme?: ThemePreference;
    focusSoundEnabled?: boolean;
    focusPauseMediaOnDone?: boolean;
}

function getDirectionalBackdropLayout(anchor: AnchorPosition, theme: "smoked" | "crystal") {
    const base = theme === "crystal" ? "246,246,248" : "8,9,12";

    if (anchor === "center-left") {
        return {
            imageClass: "absolute inset-y-0 left-0 h-full w-[66%]",
            mask: "linear-gradient(to right, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 52%, transparent 100%)",
            scrim: `linear-gradient(90deg, rgba(${base},0.34) 0%, rgba(${base},0.52) 52%, rgba(${base},0.78) 100%)`,
        };
    }

    if (anchor === "center-right") {
        return {
            imageClass: "absolute inset-y-0 right-0 h-full w-[66%]",
            mask: "linear-gradient(to left, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 52%, transparent 100%)",
            scrim: `linear-gradient(270deg, rgba(${base},0.34) 0%, rgba(${base},0.52) 52%, rgba(${base},0.78) 100%)`,
        };
    }

    if (anchor.startsWith("bottom-")) {
        return {
            imageClass: "absolute inset-x-0 bottom-0 h-[74%] w-full",
            mask: "linear-gradient(to top, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 54%, transparent 100%)",
            scrim: `linear-gradient(0deg, rgba(${base},0.34) 0%, rgba(${base},0.52) 54%, rgba(${base},0.78) 100%)`,
        };
    }

    return {
        imageClass: "absolute inset-x-0 top-0 h-[74%] w-full",
        mask: "linear-gradient(to bottom, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.62) 54%, transparent 100%)",
        scrim: `linear-gradient(180deg, rgba(${base},0.34) 0%, rgba(${base},0.52) 54%, rgba(${base},0.78) 100%)`,
    };
}

export function OverlayStage() {
    const anchor = usePillsStore((s) => s.anchor);
    const expanded = usePillsStore((s) => s.expanded);
    const activeModule = usePillsStore((s) => s.activeModule);
    const isSettingsOpen = usePillsStore((s) => s.isSettingsOpen);
    const isRecordingShortcut = usePillsStore((s) => s.isRecordingShortcut);
    const theme = usePillsStore((s) => s.theme);
    const themePreference = usePillsStore((s) => s.themePreference);

    const setActiveModule = usePillsStore((s) => s.setActiveModule);
    const expandContextual = usePillsStore((s) => s.expandContextual);
    const collapse = usePillsStore((s) => s.collapse);
    const toggleSettings = usePillsStore((s) => s.toggleSettings);

    const isFocusRunning = useFocusStore((s) => s.status === "running");
    const focusStatus = useFocusStore((s) => s.status);
    const focusRemainingMs = useFocusStore((s) => s.remainingMs);
    const focusCompletionAlert = useFocusStore((s) => s.completionAlert);
    const clearFocusCompletionAlert = useFocusStore((s) => s.clearCompletionAlert);
    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaThumbnail = useMediaStore((s) => s.thumbnail);
    const isShelfDragOver = useShelfStore((s) => s.isDragOver);
    const shelfItemCount = useShelfStore((s) => s.items.length);

    const notchRectRef = useRef<LogicalRect | null>(null);
    const trayMenuRectRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null);
    const externalOpenGraceUntilRef = useRef(0);
    const moduleContentRef = useRef<HTMLDivElement>(null);
    const collapsedInnerRef = useRef<HTMLDivElement>(null);
    const prevViewKeyRef = useRef<string>(isSettingsOpen ? "settings" : activeModule);
    const prevCollapsedModeRef = useRef<string>("idle");
    const volumeHudTimerRef = useRef<number | null>(null);
    const lastAlertIdRef = useRef<number | null>(null);

    const [focusAlertHighlight, setFocusAlertHighlight] = useState(false);
    const [volumeHud, setVolumeHud] = useState<VolumeHudState | null>(null);
    const [micState, setMicState] = useState<MicHudState>({ inUse: false, muted: false, hasDevice: false });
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
            if (key === "settings") return MODULE_ORDER.length;
            return MODULE_ORDER.indexOf(key as PillId);
        };
        const dir = orderIndex(viewKey) >= orderIndex(prev) ? 1 : -1;

        gsap.fromTo(
            moduleContentRef.current,
            {
                autoAlpha: 0,
                x: reduced ? 0 : dir * 6,
            },
            {
                autoAlpha: 1,
                x: 0,
                clearProps: "opacity,visibility,transform",
                duration: motionDuration(ISLAND_MOTION.tabContent.duration),
                ease: ISLAND_MOTION.tabContent.ease,
                overwrite: "auto",
            },
        );
    }, [viewKey, expanded]);

    useEffect(() => {
        if (!expanded && moduleContentRef.current) {
            gsap.killTweensOf(moduleContentRef.current);
            gsap.set(moduleContentRef.current, { clearProps: "opacity,visibility,transform" });
        }
    }, [expanded]);

    useEffect(() => {
        const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    useEffect(() => {
        if (themePreference !== "system" || typeof window.matchMedia !== "function") return;
        const mql = window.matchMedia("(prefers-color-scheme: light)");
        const apply = (isLight: boolean) => {
            usePillsStore.getState().setTheme(isLight ? "crystal" : "smoked");
        };
        const onChange = (e: MediaQueryListEvent) => apply(e.matches);
        mql.addEventListener("change", onChange);
        return () => mql.removeEventListener("change", onChange);
    }, [themePreference]);

    useEffect(() => {
        let cancelled = false;
        const pollMic = () => {
            invoke<MicHudState>("mic_get_state")
                .then((next) => {
                    if (!cancelled) setMicState(next);
                })
                .catch((err) => logIpcError("mic_get_state", err));
        };
        pollMic();
        const id = window.setInterval(pollMic, 2500);
        return () => {
            cancelled = true;
            window.clearInterval(id);
        };
    }, []);

    const handleToggleMic = useCallback(() => {
        invoke<MicHudState>("mic_toggle_mute")
            .then((next) => setMicState(next))
            .catch((err) => logIpcError("mic_toggle_mute", err));
    }, []);

    const handleToggleVolumeMute = useCallback(() => {
        invoke<VolumeHudState>("audio_toggle_mute")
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
            .catch((err) => logIpcError("audio_toggle_mute", err));
    }, []);

    const syncRectsToRust = useCallback(() => {
        const list: { id: string; x: number; y: number; width: number; height: number }[] = [];
        if (notchRectRef.current) {
            list.push(notchRectRef.current);
        }
        if (trayMenuRectRef.current) {
            list.push({ id: "tray-menu", ...trayMenuRectRef.current });
        }
        invoke("set_pill_rects", { rects: list }).catch((err) => logIpcError("set_pill_rects", err));
    }, []);

    const handleRectChange = useCallback(
        (rect: LogicalRect) => {
            notchRectRef.current = rect;
            syncRectsToRust();
        },
        [syncRectsToRust],
    );

    const trayMenuItemCount = 4 + (mediaHasSession ? 1 : 0) + (focusStatus !== "idle" ? 1 : 0);

    const trayMenuRect = useMemo(
        () => (trayMenu ? computeTrayMenuRect(trayMenu, viewport.w, viewport.h, trayMenuItemCount) : null),
        [trayMenu, viewport.w, viewport.h, trayMenuItemCount],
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
        let unlistenSessions: (() => void) | undefined;
        let unlistenAudio: (() => void) | undefined;

        invoke<MediaPayload>("media_get_state")
            .then((initial) => {
                if (!cancelled) useMediaStore.getState().applyState(initial);
            })
            .catch((err) => logIpcError("media_get_state", err));

        invoke<MediaSessionSummary[]>("media_list_sessions")
            .then((list) => {
                if (!cancelled) useMediaStore.getState().applySessions(list);
            })
            .catch((err) => logIpcError("media_list_sessions", err));

        listen<MediaPayload>("media://state-changed", (event) => {
            useMediaStore.getState().applyState(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenState = fn;
            })
            .catch((err) => logIpcError("listen(media://state-changed)", err));

        listen<MediaSessionSummary[]>("media://sessions-changed", (event) => {
            useMediaStore.getState().applySessions(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenSessions = fn;
            })
            .catch((err) => logIpcError("listen(media://sessions-changed)", err));

        listen<[number, number, number, number]>("media://audio-levels", (event) => {
            useMediaStore.getState().setAudioLevels(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenAudio = fn;
            })
            .catch((err) => logIpcError("listen(media://audio-levels)", err));

        return () => {
            cancelled = true;
            unlistenState?.();
            unlistenSessions?.();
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

        const applySettingsPatch = (cfg: HydratedSettings | null) => {
            if (!cfg) return;
            const store = usePillsStore.getState();
            if (cfg.anchor) store.setAnchor(cfg.anchor);
            if (typeof cfg.opacity === "number") store.setOpacity(cfg.opacity);
            if (cfg.theme) store.setThemePreference(cfg.theme);
            store.setFocusPrefs({
                soundEnabled: cfg.focusSoundEnabled,
                pauseMediaOnDone: cfg.focusPauseMediaOnDone,
            });
        };

        Promise.all([
            invoke<HydratedSettings>("settings_get").catch((err) => {
                logIpcError("settings_get", err);
                return null;
            }),
            invoke<string>("settings_get_effective_theme").catch((err) => {
                logIpcError("settings_get_effective_theme", err);
                return null;
            }),
        ])
            .then(([cfg, resolvedTheme]) => {
                if (cancelled) return;
                applySettingsPatch(cfg);
                if (resolvedTheme) {
                    usePillsStore.getState().setTheme(resolvedTheme === "crystal" ? "crystal" : "smoked");
                }
                void useShelfStore.getState().hydratePersistedPaths();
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
            .catch((err) => logIpcError("listen(settings://theme-changed)", err));

        listen<HydratedSettings>("settings://changed", (event) => {
            applySettingsPatch(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenSettings = fn;
            })
            .catch((err) => logIpcError("listen(settings://changed)", err));

        listen<AnchorPosition>("window://anchor-changed", (event) => {
            usePillsStore.getState().setAnchor(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenAnchor = fn;
            })
            .catch((err) => logIpcError("listen(window://anchor-changed)", err));

        listen("island://toggle-expand", () => {
            const hasMedia = useMediaStore.getState().hasSession;
            const hasFocus = useFocusStore.getState().status !== "idle";
            usePillsStore.getState().toggleExpanded(hasMedia, hasFocus);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenToggle = fn;
            })
            .catch((err) => logIpcError("listen(island://toggle-expand)", err));

        listen("island://open-settings", () => {
            setTrayMenu(null);
            externalOpenGraceUntilRef.current = Date.now() + 2500;
            usePillsStore.getState().openSettings();
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenOpenSettings = fn;
            })
            .catch((err) => logIpcError("listen(island://open-settings)", err));

        listen<TrayMenuState>("tray://context-menu", (event) => {
            setTrayMenu(event.payload);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenTrayMenu = fn;
            })
            .catch((err) => logIpcError("listen(tray://context-menu)", err));

        listen("tray://context-menu-dismiss", () => {
            setTrayMenu(null);
        })
            .then((fn) => {
                if (cancelled) fn();
                else unlistenTrayDismiss = fn;
            })
            .catch((err) => logIpcError("listen(tray://context-menu-dismiss)", err));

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
            .catch((err) => logIpcError("listen(island://cursor-outside)", err));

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
                const shelf = useShelfStore.getState();
                if (shelf.isDraggingOut) return;
                const payload = event.payload;
                if (payload.type === "enter" || payload.type === "over") {
                    shelf.setDragOver(true);
                    usePillsStore.getState().openModule("shelf");
                } else if (payload.type === "drop") {
                    shelf.setDragOver(false);
                    void shelf.addPaths(payload.paths);
                    usePillsStore.getState().openModule("shelf");
                } else {
                    shelf.setDragOver(false);
                }
            })
                .then((fn) => {
                    if (cancelled) fn();
                    else unlistenDragDrop = fn;
                })
                .catch((err) => logIpcError("onDragDropEvent", err));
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
        invoke("window_set_anchor", { anchor: nextAnchor }).catch((err) => logIpcError("window_set_anchor", err));
    }, []);

    const handleHtmlDragEnter = useCallback((e: React.DragEvent<HTMLElement>) => {
        const shelf = useShelfStore.getState();
        if (shelf.isDraggingOut) return;
        const types = Array.from(e.dataTransfer?.types ?? []);
        const hasPayload = types.includes("Files") || types.includes("text/plain") || types.includes("text/uri-list");
        if (!hasPayload) return;
        e.preventDefault();
        shelf.setDragOver(true);
        usePillsStore.getState().openModule("shelf");
    }, []);

    const handleHtmlDragOver = useCallback((e: React.DragEvent<HTMLElement>) => {
        if (useShelfStore.getState().isDraggingOut) return;
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (types.includes("text/plain") || types.includes("text/uri-list")) {
            e.preventDefault();
        }
    }, []);

    const handleHtmlDrop = useCallback((e: React.DragEvent<HTMLElement>) => {
        const shelf = useShelfStore.getState();
        if (shelf.isDraggingOut) return;
        shelf.setDragOver(false);
        const files = Array.from(e.dataTransfer?.files ?? []);
        const imageFile = files.find((f) => f.type.startsWith("image/"));
        if (imageFile) {
            e.preventDefault();
            void shelf.addImageBlob(imageFile);
            usePillsStore.getState().openModule("shelf");
            return;
        }
        const text = e.dataTransfer?.getData("text/plain") ?? "";
        if (text.trim()) {
            e.preventDefault();
            shelf.addTextSnippet(text);
            usePillsStore.getState().openModule("shelf");
        }
    }, []);

    const handleHtmlDragLeave = useCallback((e: React.DragEvent<HTMLElement>) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        useShelfStore.getState().setDragOver(false);
    }, []);

    useEffect(() => {
        if (!focusCompletionAlert) return;
        if (lastAlertIdRef.current !== focusCompletionAlert.id) {
            lastAlertIdRef.current = focusCompletionAlert.id;
            const { focusSoundEnabled, focusPauseMediaOnDone } = usePillsStore.getState();
            if (focusSoundEnabled) {
                playFocusChime(focusCompletionAlert.kind);
            }
            if (focusCompletionAlert.kind === "focus-done" && focusPauseMediaOnDone) {
                useMediaStore.getState().pauseIfPlaying();
            }
        }

        setFocusAlertHighlight(true);
        const rimTimer = window.setTimeout(() => setFocusAlertHighlight(false), 2000);
        return () => window.clearTimeout(rimTimer);
    }, [focusCompletionAlert]);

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
                .catch((err) => logIpcError("audio_adjust_volume", err));
        },
        [expanded, isSettingsOpen, activeModule],
    );

    const vertical = isVerticalAnchor(anchor);
    const hasActiveFocus = focusStatus !== "idle";
    const showMediaCompact = mediaHasSession;
    const showFocusCompact = hasActiveFocus;
    const hasTransientHud = Boolean(volumeHud || focusCompletionAlert);

    const collapsedDims = getUnifiedNotchDimensions(
        anchor,
        false,
        false,
        showMediaCompact,
        showFocusCompact,
        hasTransientHud,
        viewport.h,
    );
    const dims = getUnifiedNotchDimensions(
        anchor,
        expanded,
        isSettingsOpen,
        showMediaCompact,
        showFocusCompact,
        hasTransientHud,
        viewport.h,
    );

    const showMediaBackdrop = Boolean(mediaThumbnail && mediaHasSession) && !focusCompletionAlert;

    const backdropLayout = getDirectionalBackdropLayout(anchor, theme);

    const collapsedMode = volumeHud
        ? "volume"
        : focusCompletionAlert
          ? "focus-alert"
          : showMediaCompact && showFocusCompact
            ? "duo"
            : showMediaCompact
              ? "media"
              : showFocusCompact
                ? "focus"
                : "idle";

    useEffect(() => {
        const prev = prevCollapsedModeRef.current;
        prevCollapsedModeRef.current = collapsedMode;
        if (prev === collapsedMode || expanded || !collapsedInnerRef.current) return;

        gsap.fromTo(
            collapsedInnerRef.current,
            { autoAlpha: 0 },
            {
                autoAlpha: 1,
                clearProps: "opacity,visibility",
                duration: motionDuration(0.16),
                ease: ISLAND_MOTION.tabContent.ease,
                overwrite: "auto",
            },
        );
    }, [collapsedMode, expanded]);

    if (!hydrated) {
        return <main className="relative h-full w-full overflow-hidden select-none" />;
    }

    const handleExpand = () => {
        if (focusCompletionAlert) {
            clearFocusCompletionAlert();
            usePillsStore.getState().openModule("focus");
            return;
        }
        expandContextual(mediaHasSession, hasActiveFocus);
    };

    const collapsedAriaLabel = focusCompletionAlert
        ? "Foco concluído — abrir FlowNotch"
        : showMediaCompact
          ? "Abrir controles de mídia do FlowNotch"
          : showFocusCompact
            ? "Abrir temporizador de foco do FlowNotch"
            : "Expandir FlowNotch";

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
                collapsedAriaLabel={collapsedAriaLabel}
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
                            transitionTimingFunction: "var(--ease-fluid)",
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
                                        opacity: !expanded
                                            ? 0.34
                                            : isSettingsOpen
                                              ? theme === "crystal"
                                                  ? 0.18
                                                  : 0.22
                                              : theme === "crystal"
                                                ? 0.26
                                                : 0.36,
                                        filter: "blur(20px) saturate(1.06)",
                                        transform: "scale(1.12)",
                                    }}
                                />
                            </div>
                        )}
                        <div className="absolute inset-0" style={{ background: backdropLayout.scrim }} />
                    </div>
                }
                collapsedContent={
                    <div ref={collapsedInnerRef} className="h-full w-full">
                        <CompactNotchView
                            vertical={vertical}
                            volumeHud={volumeHud}
                            focusCompletionAlert={focusCompletionAlert}
                            showMediaCompact={showMediaCompact}
                            showFocusCompact={showFocusCompact}
                            shelfItemCount={shelfItemCount}
                            mic={micState}
                            onToggleMic={handleToggleMic}
                        />
                    </div>
                }
                expandedContent={
                    <div className="flex h-full w-full flex-col">
                        <NotchHeader
                            expanded={expanded}
                            activeModule={activeModule}
                            isSettingsOpen={isSettingsOpen}
                            volumeHud={volumeHud}
                            mic={micState}
                            hasActiveFocus={hasActiveFocus}
                            isFocusRunning={isFocusRunning}
                            focusRemainingMs={focusRemainingMs}
                            onSelectModule={setActiveModule}
                            onToggleSettings={toggleSettings}
                            onToggleMic={handleToggleMic}
                            onToggleVolumeMute={handleToggleVolumeMute}
                        />

                        <div
                            ref={moduleContentRef}
                            id={isSettingsOpen ? "notch-panel-settings" : `notch-panel-${activeModule}`}
                            role={isSettingsOpen ? "region" : "tabpanel"}
                            aria-labelledby={!isSettingsOpen ? `notch-tab-${activeModule}` : undefined}
                            aria-label={isSettingsOpen ? "Configurações" : MODULE_META[activeModule].label}
                            className="min-h-0 flex-1"
                        >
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
                    onResetAnchor={() => handleAnchorChange("top-center")}
                    onClose={() => setTrayMenu(null)}
                />
            )}
        </main>
    );
}
