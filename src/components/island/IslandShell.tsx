import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useFocusStore } from "../../stores/useFocusStore";
import { getIslandDimensions, isSideAnchor, useIslandStore } from "../../stores/useIslandStore";
import { type MediaPayload, useMediaStore } from "../../stores/useMediaStore";
import { useShelfStore } from "../../stores/useShelfStore";
import {
    EASE_MORPH,
    EASE_SNAP,
    getAnchorOffset,
    getMorphSquash,
    ISLAND_MOTION,
    motionDuration,
    prefersReducedMotion,
} from "../../styles/motion";
import type { AnchorPosition, IslandState, IslandTab } from "../../types";
import { CompactFocus } from "../modules/focus/CompactFocus";
import { FocusModule } from "../modules/focus/FocusModule";
import { CompactMedia } from "../modules/media/CompactMedia";
import { MediaModule } from "../modules/media/MediaModule";
import { SettingsModule } from "../modules/settings/SettingsModule";
import { ShelfModule } from "../modules/shelf/ShelfModule";
import { CrossfadeImage } from "../ui/CrossfadeImage";
import { CompactDual } from "./CompactDual";
import { SegmentedTabs } from "./SegmentedTabs";

const HOVER_INTENT_MS = 130;
const COLLAPSE_GRACE_MS = 320;
const TAB_ORDER: Record<IslandTab, number> = {
    media: 0,
    shelf: 1,
    focus: 2,
};

const ANCHOR_TRANSFORM_ORIGIN: Record<AnchorPosition, string> = {
    "top-left": "top left",
    "top-center": "top center",
    "top-right": "top right",
    "center-left": "center left",
    "center-right": "center right",
    "bottom-left": "bottom left",
    "bottom-center": "bottom center",
    "bottom-right": "bottom right",
};

function getAnchorPinnedStyle(anchor: AnchorPosition, width: number, height: number): React.CSSProperties {
    const style: React.CSSProperties = { width, height };

    if (anchor.endsWith("-left")) {
        style.left = 0;
    } else if (anchor.endsWith("-right")) {
        style.right = 0;
    } else {
        style.left = "50%";
        style.marginLeft = -width / 2;
    }

    if (anchor.startsWith("top-")) {
        style.top = 0;
    } else if (anchor.startsWith("bottom-")) {
        style.bottom = 0;
    } else {
        style.top = "50%";
        style.marginTop = -height / 2;
    }

    return style;
}

export function IslandShell() {
    const state = useIslandStore((s) => s.state);
    const activeTab = useIslandStore((s) => s.activeTab);
    const compactSource = useIslandStore((s) => s.compactSource);
    const theme = useIslandStore((s) => s.theme);
    const anchor = useIslandStore((s) => s.anchor);
    const isSettingsOpen = useIslandStore((s) => s.isSettingsOpen);
    const expand = useIslandStore((s) => s.expand);
    const collapse = useIslandStore((s) => s.collapse);
    const setActiveTab = useIslandStore((s) => s.setActiveTab);
    const toggleSettings = useIslandStore((s) => s.toggleSettings);

    const isFocusRunning = useFocusStore((s) => s.status === "running");
    const mediaHasSession = useMediaStore((s) => s.hasSession);
    const mediaThumbnail = useMediaStore((s) => s.thumbnail);
    const isShelfDragOver = useShelfStore((s) => s.isDragOver);

    const shellRef = useRef<HTMLDivElement>(null);
    const compactContentRef = useRef<HTMLDivElement>(null);
    const expandedContentRef = useRef<HTMLDivElement>(null);
    const tabContentRef = useRef<HTMLDivElement>(null);
    const specularRef = useRef<HTMLDivElement>(null);

    const hoverTimerRef = useRef<number | null>(null);
    const collapseTimerRef = useRef<number | null>(null);
    const morphTlRef = useRef<gsap.core.Timeline | null>(null);
    const tabTlRef = useRef<gsap.core.Timeline | null>(null);

    const prevStateRef = useRef<IslandState>(state);
    const prevTabRef = useRef<IslandTab>(activeTab);
    const prevSettingsOpenRef = useRef<boolean>(isSettingsOpen);
    const hasMountedRef = useRef(false);
    const didDragRef = useRef(false);
    const [isDraggingWindow, setIsDraggingWindow] = useState(false);

    const specularXTo = useRef<gsap.QuickToFunc | null>(null);
    const specularYTo = useRef<gsap.QuickToFunc | null>(null);

    const side = isSideAnchor(anchor);
    const dims = getIslandDimensions(state, activeTab, compactSource, anchor, isSettingsOpen);
    const compactDims = getIslandDimensions("compact", activeTab, compactSource, anchor, false);
    const expandedDims = getIslandDimensions("expanded", activeTab, compactSource, anchor, isSettingsOpen);

    const showAlbumBackdrop =
        Boolean(mediaHasSession && mediaThumbnail) &&
        ((state === "expanded" && activeTab === "media" && !isSettingsOpen) ||
            (state === "compact" && (compactSource === "media" || compactSource === "both")));

    const clearTimers = () => {
        if (hoverTimerRef.current !== null) {
            window.clearTimeout(hoverTimerRef.current);
            hoverTimerRef.current = null;
        }
        if (collapseTimerRef.current !== null) {
            window.clearTimeout(collapseTimerRef.current);
            collapseTimerRef.current = null;
        }
    };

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
                if (cancelled) {
                    fn();
                } else {
                    unlistenState = fn;
                }
            })
            .catch(() => {});

        listen<[number, number, number, number]>("media://audio-levels", (event) => {
            useMediaStore.getState().setAudioLevels(event.payload);
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenAudio = fn;
                }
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
        let unlistenToggle: (() => void) | undefined;
        let unlistenOpenSettings: (() => void) | undefined;
        let unlistenAnchor: (() => void) | undefined;
        let unlistenDragStart: (() => void) | undefined;
        let unlistenDragEnd: (() => void) | undefined;

        invoke<{ anchor?: AnchorPosition }>("settings_get")
            .then((cfg) => {
                if (!cancelled && cfg?.anchor) {
                    useIslandStore.getState().setAnchor(cfg.anchor);
                }
            })
            .catch(() => {});

        invoke<string>("settings_get_effective_theme")
            .then((resolved) => {
                if (!cancelled) {
                    useIslandStore.getState().setTheme(resolved === "crystal" ? "crystal" : "smoked");
                }
            })
            .catch(() => {});

        listen<string>("settings://theme-changed", (event) => {
            useIslandStore.getState().setTheme(event.payload === "crystal" ? "crystal" : "smoked");
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenTheme = fn;
                }
            })
            .catch(() => {});

        listen<AnchorPosition>("window://anchor-changed", (event) => {
            useIslandStore.getState().setAnchor(event.payload);
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenAnchor = fn;
                }
            })
            .catch(() => {});

        listen("window://drag-started", () => {
            clearTimers();
            setIsDraggingWindow(true);
            if (shellRef.current) {
                gsap.to(shellRef.current, {
                    scale: 1.025,
                    duration: 0.14,
                    ease: ISLAND_MOTION.hoverBreath.ease,
                    overwrite: "auto",
                });
            }
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenDragStart = fn;
                }
            })
            .catch(() => {});

        listen("window://drag-ended", () => {
            clearTimers();
            didDragRef.current = false;
            setIsDraggingWindow(false);

            if (useIslandStore.getState().state === "expanded") {
                useIslandStore.getState().collapse();
            }

            if (shellRef.current) {
                const reduced = prefersReducedMotion();
                if (reduced) {
                    gsap.to(shellRef.current, {
                        scale: 1,
                        scaleX: 1,
                        scaleY: 1,
                        duration: motionDuration(0.12),
                        ease: EASE_SNAP,
                        overwrite: "auto",
                    });
                } else {
                    gsap.timeline({ defaults: { overwrite: "auto" } })
                        .to(shellRef.current, {
                            scaleX: 0.985,
                            scaleY: 0.985,
                            duration: 0.065,
                            ease: EASE_SNAP,
                        })
                        .to(shellRef.current, {
                            scaleX: 1,
                            scaleY: 1,
                            duration: 0.16,
                            ease: EASE_MORPH,
                        });
                }
            }
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenDragEnd = fn;
                }
            })
            .catch(() => {});

        listen("island://toggle-expand", () => {
            clearTimers();
            const current = useIslandStore.getState();
            if (current.state === "expanded") {
                current.collapse();
            } else {
                const targetTab =
                    current.compactSource === "media" || current.compactSource === "focus"
                        ? current.compactSource
                        : undefined;
                current.expand(targetTab);
            }
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenToggle = fn;
                }
            })
            .catch(() => {});

        listen("island://open-settings", () => {
            clearTimers();
            useIslandStore.getState().openSettings();
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenOpenSettings = fn;
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlistenTheme?.();
            unlistenToggle?.();
            unlistenOpenSettings?.();
            unlistenAnchor?.();
            unlistenDragStart?.();
            unlistenDragEnd?.();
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
                    clearTimers();
                    useShelfStore.getState().setDragOver(true);
                    useIslandStore.getState().expand("shelf");
                } else if (payload.type === "drop") {
                    useShelfStore.getState().setDragOver(false);
                    void useShelfStore.getState().addPaths(payload.paths);
                    useIslandStore.getState().expand("shelf");
                    if (shellRef.current && !prefersReducedMotion()) {
                        gsap.timeline({ defaults: { overwrite: "auto" } })
                            .to(shellRef.current, {
                                scaleX: 1.014,
                                scaleY: 1.014,
                                duration: 0.08,
                                ease: EASE_SNAP,
                            })
                            .to(shellRef.current, {
                                scaleX: 1,
                                scaleY: 1,
                                duration: 0.17,
                                ease: EASE_MORPH,
                            });
                    }
                } else {
                    useShelfStore.getState().setDragOver(false);
                }
            })
                .then((fn) => {
                    if (cancelled) {
                        fn();
                    } else {
                        unlistenDragDrop = fn;
                    }
                })
                .catch(() => {});
        } catch {}

        return () => {
            cancelled = true;
            unlistenDragDrop?.();
        };
    }, []);

    useGSAP(
        () => {
            const specular = specularRef.current;
            if (!specular) return;

            gsap.set(specular, { xPercent: -50, yPercent: -50, autoAlpha: 0 });
            specularXTo.current = gsap.quickTo(specular, "x", {
                duration: ISLAND_MOTION.specularFollow.duration,
                ease: ISLAND_MOTION.specularFollow.ease,
            });
            specularYTo.current = gsap.quickTo(specular, "y", {
                duration: ISLAND_MOTION.specularFollow.duration,
                ease: ISLAND_MOTION.specularFollow.ease,
            });

            return () => {
                hasMountedRef.current = false;
            };
        },
        { scope: shellRef },
    );

    useGSAP(
        () => {
            const shell = shellRef.current;
            const compactEl = compactContentRef.current;
            const expandedEl = expandedContentRef.current;
            if (!shell || !compactEl || !expandedEl) return;

            const headerLayer = expandedEl.querySelector('[data-layer="header"]');
            const bodyLayer = expandedEl.querySelector('[data-layer="body"]');
            const footerLayer = expandedEl.querySelector('[data-layer="footer"]');
            const allLayers = [headerLayer, bodyLayer, footerLayer].filter(Boolean);
            const anchorVec = getAnchorOffset(anchor);

            if (!hasMountedRef.current) {
                gsap.set(shell, {
                    width: dims.width,
                    height: dims.height,
                    borderRadius: dims.borderRadius,
                    scale: 1,
                });
                gsap.set(compactEl, {
                    autoAlpha: state === "compact" ? 1 : 0,
                });
                gsap.set(expandedEl, {
                    autoAlpha: state === "expanded" ? 1 : 0,
                });
                if (allLayers.length > 0) {
                    gsap.set(allLayers, {
                        autoAlpha: state === "expanded" ? 1 : 0,
                        x: 0,
                        y: 0,
                        scale: 1,
                    });
                }
                hasMountedRef.current = true;
                prevStateRef.current = state;
                return;
            }

            const prevState = prevStateRef.current;
            prevStateRef.current = state;

            morphTlRef.current?.kill();
            gsap.killTweensOf([expandedEl, compactEl, ...allLayers]);

            const reduced = prefersReducedMotion();
            const tl = gsap.timeline({
                defaults: { overwrite: "auto" },
            });

            if (state === "expanded" && prevState !== "expanded") {
                if (prevState === "compact") {
                    tl.to(
                        compactEl,
                        {
                            autoAlpha: 0,
                            scale: reduced ? 1 : 0.96,
                            duration: motionDuration(0.075),
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    );
                } else {
                    tl.set(compactEl, { autoAlpha: 0 }, 0);
                }

                const expandDur = motionDuration(ISLAND_MOTION.shellExpand.duration);
                tl.set(expandedEl, { autoAlpha: 1 }, 0).to(
                    shell,
                    {
                        width: dims.width,
                        height: dims.height,
                        borderRadius: dims.borderRadius,
                        duration: expandDur,
                        ease: ISLAND_MOTION.shellExpand.ease,
                    },
                    0,
                );

                if (!reduced) {
                    const squash = getMorphSquash(anchor, true);
                    tl.to(
                        shell,
                        {
                            scaleX: squash.scaleX,
                            scaleY: squash.scaleY,
                            duration: expandDur * 0.36,
                            ease: EASE_SNAP,
                        },
                        0,
                    ).to(
                        shell,
                        {
                            scaleX: 1,
                            scaleY: 1,
                            duration: expandDur * 0.72,
                            ease: EASE_MORPH,
                        },
                        expandDur * 0.32,
                    );
                } else {
                    tl.to(shell, { scaleX: 1, scaleY: 1, duration: expandDur, ease: EASE_SNAP }, 0);
                }

                const animateLayerIn = (
                    el: Element | null,
                    offsetX: number,
                    offsetY: number,
                    startScale: number,
                    duration: number,
                    at: number,
                    ease: gsap.EaseFunction | string,
                ) => {
                    if (!el) return;
                    const currentOpacity = Number(gsap.getProperty(el, "opacity")) || 0;
                    const dur = motionDuration(duration);
                    if (reduced || currentOpacity > 0.15) {
                        tl.to(el, { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: dur, ease }, reduced ? 0 : at * 0.5);
                    } else {
                        tl.fromTo(
                            el,
                            { autoAlpha: 0, x: offsetX, y: offsetY, scale: startScale },
                            { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: dur, ease },
                            at,
                        );
                    }
                };

                animateLayerIn(
                    headerLayer,
                    anchorVec.x * 0.35,
                    anchorVec.y * 0.35,
                    0.99,
                    ISLAND_MOTION.layerHeaderIn.duration,
                    ISLAND_MOTION.layerHeaderIn.at,
                    ISLAND_MOTION.layerHeaderIn.ease,
                );
                animateLayerIn(
                    bodyLayer,
                    anchorVec.x,
                    anchorVec.y,
                    0.982,
                    ISLAND_MOTION.layerBodyIn.duration,
                    ISLAND_MOTION.layerBodyIn.at,
                    ISLAND_MOTION.layerBodyIn.ease,
                );
                animateLayerIn(
                    footerLayer,
                    anchorVec.x * 0.65,
                    anchorVec.y * 0.65,
                    0.99,
                    ISLAND_MOTION.layerFooterIn.duration,
                    ISLAND_MOTION.layerFooterIn.at,
                    ISLAND_MOTION.layerFooterIn.ease,
                );
            } else if (state !== "expanded" && prevState === "expanded") {
                const outDur = motionDuration(ISLAND_MOTION.layersOut.duration);
                const collapseDur = motionDuration(ISLAND_MOTION.shellCollapse.duration);

                if (allLayers.length > 0) {
                    tl.to(
                        allLayers,
                        {
                            autoAlpha: 0,
                            x: reduced ? 0 : anchorVec.x * 0.35,
                            y: reduced ? 0 : anchorVec.y * 0.35,
                            duration: outDur,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    );
                }

                tl.set(expandedEl, { autoAlpha: 0 }, outDur).to(
                    shell,
                    {
                        width: dims.width,
                        height: dims.height,
                        borderRadius: dims.borderRadius,
                        duration: collapseDur,
                        ease: ISLAND_MOTION.shellCollapse.ease,
                    },
                    reduced ? 0 : 0.015,
                );

                if (!reduced) {
                    const squash = getMorphSquash(anchor, false);
                    tl.to(
                        shell,
                        {
                            scaleX: squash.scaleX,
                            scaleY: squash.scaleY,
                            duration: collapseDur * 0.38,
                            ease: EASE_SNAP,
                        },
                        0.015,
                    ).to(
                        shell,
                        {
                            scaleX: 1,
                            scaleY: 1,
                            duration: collapseDur * 0.68,
                            ease: EASE_MORPH,
                        },
                        0.015 + collapseDur * 0.34,
                    );
                } else {
                    tl.to(shell, { scaleX: 1, scaleY: 1, duration: collapseDur, ease: EASE_SNAP }, 0);
                }

                if (state === "compact") {
                    tl.fromTo(
                        compactEl,
                        { autoAlpha: 0, scale: reduced ? 1 : 0.96 },
                        {
                            autoAlpha: 1,
                            scale: 1,
                            duration: motionDuration(0.17),
                            ease: ISLAND_MOTION.layerBodyIn.ease,
                        },
                        reduced ? 0 : 0.06,
                    );
                } else {
                    tl.set(compactEl, { autoAlpha: 0 }, 0);
                }
            } else {
                const resizeDur = motionDuration(ISLAND_MOTION.shellResize.duration);
                if (state === "expanded") {
                    tl.set(compactEl, { autoAlpha: 0 }, 0).set(expandedEl, { autoAlpha: 1 }, 0).to(
                        shell,
                        {
                            width: dims.width,
                            height: dims.height,
                            borderRadius: dims.borderRadius,
                            scaleX: 1,
                            scaleY: 1,
                            duration: resizeDur,
                            ease: ISLAND_MOTION.shellResize.ease,
                        },
                        0,
                    );
                } else {
                    tl.set(expandedEl, { autoAlpha: 0 }, 0);
                    if (allLayers.length > 0) {
                        tl.set(allLayers, { autoAlpha: 0 }, 0);
                    }
                    if (state === "compact") {
                        tl.to(
                            shell,
                            {
                                width: dims.width,
                                height: dims.height,
                                borderRadius: dims.borderRadius,
                                scaleX: 1,
                                scaleY: 1,
                                duration: resizeDur,
                                ease: ISLAND_MOTION.shellResize.ease,
                            },
                            0,
                        ).fromTo(
                            compactEl,
                            { autoAlpha: 0, scale: reduced ? 1 : 0.97 },
                            {
                                autoAlpha: 1,
                                scale: 1,
                                duration: motionDuration(0.17),
                                ease: ISLAND_MOTION.layerBodyIn.ease,
                            },
                            reduced ? 0 : 0.035,
                        );
                    } else {
                        tl.to(
                            compactEl,
                            {
                                autoAlpha: 0,
                                scale: reduced ? 1 : 0.97,
                                duration: motionDuration(0.075),
                                ease: ISLAND_MOTION.layersOut.ease,
                            },
                            0,
                        ).to(
                            shell,
                            {
                                width: dims.width,
                                height: dims.height,
                                borderRadius: dims.borderRadius,
                                scaleX: 1,
                                scaleY: 1,
                                duration: resizeDur,
                                ease: ISLAND_MOTION.shellResize.ease,
                            },
                            reduced ? 0 : 0.015,
                        );
                    }
                }
            }

            morphTlRef.current = tl;
        },
        {
            scope: shellRef,
            dependencies: [state, dims.width, dims.height, dims.borderRadius, anchor],
        },
    );

    useGSAP(
        () => {
            const content = tabContentRef.current;
            if (!content || state !== "expanded") {
                prevTabRef.current = activeTab;
                prevSettingsOpenRef.current = isSettingsOpen;
                return;
            }

            const prevTab = prevTabRef.current;
            const prevSettings = prevSettingsOpenRef.current;
            prevTabRef.current = activeTab;
            prevSettingsOpenRef.current = isSettingsOpen;
            if (prevTab === activeTab && prevSettings === isSettingsOpen) return;

            tabTlRef.current?.kill();

            const reduced = prefersReducedMotion();
            const direction =
                isSettingsOpen !== prevSettings
                    ? isSettingsOpen
                        ? 1
                        : -1
                    : TAB_ORDER[activeTab] > TAB_ORDER[prevTab]
                      ? 1
                      : -1;
            const targets = content.querySelectorAll('[data-layer="body"], [data-layer="footer"]');
            const animatedNodes = targets.length > 0 ? targets : content;

            tabTlRef.current = gsap.timeline({ defaults: { overwrite: "auto" } }).fromTo(
                animatedNodes,
                {
                    autoAlpha: 0,
                    x: reduced ? 0 : direction * 8,
                    y: reduced ? 0 : 2,
                },
                {
                    autoAlpha: 1,
                    x: 0,
                    y: 0,
                    duration: motionDuration(ISLAND_MOTION.tabContent.duration),
                    stagger: reduced ? 0 : ISLAND_MOTION.tabContent.stagger,
                    ease: ISLAND_MOTION.tabContent.ease,
                },
            );
        },
        { scope: shellRef, dependencies: [activeTab, isSettingsOpen] },
    );

    useEffect(() => {
        invoke("set_island_bounds", {
            width: dims.width,
            height: dims.height,
        }).catch(() => {});
    }, [dims.width, dims.height]);

    useEffect(() => {
        let cancelled = false;
        let unlisten: (() => void) | undefined;

        listen("island://cursor-outside", () => {
            if (specularRef.current) {
                gsap.to(specularRef.current, {
                    autoAlpha: 0,
                    duration: 0.2,
                    ease: "power2.out",
                    overwrite: "auto",
                });
            }
            if (shellRef.current && useIslandStore.getState().state !== "expanded") {
                gsap.to(shellRef.current, {
                    scale: 1,
                    duration: 0.2,
                    ease: ISLAND_MOTION.hoverBreath.ease,
                    overwrite: "auto",
                });
            }

            clearTimers();
            const store = useIslandStore.getState();
            if (store.state === "expanded" && !store.isRecordingShortcut) {
                collapseTimerRef.current = window.setTimeout(() => {
                    if (!useIslandStore.getState().isRecordingShortcut) {
                        useIslandStore.getState().collapse();
                    }
                }, COLLAPSE_GRACE_MS);
            }
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlisten = fn;
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
            unlisten?.();
            clearTimers();
        };
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const store = useIslandStore.getState();
            if (e.key === "Escape" && store.state === "expanded" && !store.isRecordingShortcut) {
                clearTimers();
                collapse();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [collapse]);

    const handleMouseEnter = () => {
        clearTimers();

        if (specularRef.current) {
            gsap.to(specularRef.current, {
                autoAlpha: 1,
                duration: 0.22,
                ease: "power2.out",
                overwrite: "auto",
            });
        }

        if (state !== "expanded") {
            if (shellRef.current && !prefersReducedMotion()) {
                gsap.to(shellRef.current, {
                    scaleX: ISLAND_MOTION.hoverBreath.scale,
                    scaleY: ISLAND_MOTION.hoverBreath.scale,
                    duration: ISLAND_MOTION.hoverBreath.duration,
                    ease: ISLAND_MOTION.hoverBreath.ease,
                    overwrite: "auto",
                });
            }

            hoverTimerRef.current = window.setTimeout(() => {
                const targetTab = compactSource === "media" || compactSource === "focus" ? compactSource : undefined;
                expand(targetTab);
            }, HOVER_INTENT_MS);
        }
    };

    const handleMouseLeave = () => {
        clearTimers();

        if (specularRef.current) {
            gsap.to(specularRef.current, {
                autoAlpha: 0,
                duration: 0.18,
                ease: "power2.out",
                overwrite: "auto",
            });
        }

        if (state !== "expanded" && shellRef.current) {
            gsap.to(shellRef.current, {
                scaleX: 1,
                scaleY: 1,
                duration: motionDuration(0.16),
                ease: ISLAND_MOTION.hoverBreath.ease,
                overwrite: "auto",
            });
        }

        if (state === "expanded" && !useIslandStore.getState().isRecordingShortcut) {
            collapseTimerRef.current = window.setTimeout(() => {
                if (!useIslandStore.getState().isRecordingShortcut) {
                    collapse();
                }
            }, COLLAPSE_GRACE_MS);
        }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const el = shellRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        specularXTo.current?.(e.clientX - rect.left);
        specularYTo.current?.(e.clientY - rect.top);
    };

    const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, [role="slider"], input, a, [data-no-window-drag]')) {
            return;
        }
        clearTimers();
        dragStartRef.current = { x: e.screenX, y: e.screenY, pointerId: e.pointerId };
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const origin = dragStartRef.current;
        if (!origin) return;
        if (Math.hypot(e.screenX - origin.x, e.screenY - origin.y) >= 6) {
            dragStartRef.current = null;
            try {
                e.currentTarget.releasePointerCapture(origin.pointerId);
            } catch {}
            didDragRef.current = true;
            clearTimers();
            void invoke("window_drag_start").catch(() => {});
        }
    };

    const handlePointerUpOrCancel = () => {
        dragStartRef.current = null;
    };

    const handleClick = () => {
        if (didDragRef.current) {
            didDragRef.current = false;
            return;
        }
        if (state !== "expanded") {
            clearTimers();
            const targetTab = compactSource === "media" || compactSource === "focus" ? compactSource : undefined;
            expand(targetTab);
        }
    };

    return (
        <div
            ref={shellRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onMouseMove={handleMouseMove}
            onClick={handleClick}
            className="liquid-glass liquid-glass-morph relative overflow-hidden"
            style={{
                width: 104,
                height: 24,
                borderRadius: 12,
                transformOrigin: ANCHOR_TRANSFORM_ORIGIN[anchor],
                cursor: isDraggingWindow ? "grabbing" : state === "expanded" ? "default" : "pointer",
                borderColor: isShelfDragOver || isDraggingWindow ? "var(--rim-top)" : undefined,
            }}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 transition-opacity"
                style={{
                    opacity: showAlbumBackdrop ? 1 : 0,
                    transitionDuration: "var(--dur-smooth)",
                    transitionTimingFunction: "var(--ease-settle)",
                }}
            >
                {mediaThumbnail && (
                    <CrossfadeImage
                        src={mediaThumbnail}
                        className="absolute inset-y-0 right-0 h-full w-[62%]"
                        style={{
                            WebkitMaskImage:
                                "linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.68) 45%, rgba(0,0,0,0.16) 78%, transparent 100%)",
                            maskImage:
                                "linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.68) 45%, rgba(0,0,0,0.16) 78%, transparent 100%)",
                        }}
                        imgStyle={{
                            opacity: state === "compact" ? 0.34 : theme === "crystal" ? 0.42 : 0.62,
                        }}
                    />
                )}
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            theme === "crystal"
                                ? "linear-gradient(180deg, rgba(248,249,252,0.52) 0%, rgba(248,249,252,0.12) 45%, rgba(248,249,252,0.62) 100%)"
                                : "linear-gradient(180deg, rgba(14,15,19,0.52) 0%, rgba(14,15,19,0.12) 45%, rgba(14,15,19,0.66) 100%)",
                    }}
                />
            </div>

            <div
                ref={specularRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 z-1 h-55 w-55 rounded-full opacity-0"
                style={{
                    background: "radial-gradient(circle, var(--specular-cursor) 0%, transparent 70%)",
                    willChange: "transform, opacity",
                }}
            />

            <div
                ref={compactContentRef}
                aria-hidden={state !== "compact"}
                className="absolute z-10 opacity-0"
                style={{
                    ...getAnchorPinnedStyle(anchor, compactDims.width, compactDims.height),
                    pointerEvents: state === "compact" ? "auto" : "none",
                    willChange: "opacity, transform",
                }}
            >
                {compactSource === "focus" && <CompactFocus vertical={side} />}
                {compactSource === "media" && <CompactMedia vertical={side} anchor={anchor} />}
                {compactSource === "both" && <CompactDual vertical={side} anchor={anchor} />}
            </div>

            <div
                ref={expandedContentRef}
                aria-hidden={state !== "expanded"}
                className="absolute z-10 flex flex-col p-4 opacity-0"
                style={{
                    ...getAnchorPinnedStyle(anchor, expandedDims.width, expandedDims.height),
                    pointerEvents: state === "expanded" ? "auto" : "none",
                    willChange: "opacity",
                }}
            >
                <div data-layer="header" className="relative mb-3 flex h-7.5 shrink-0 items-center justify-center">
                    <SegmentedTabs activeTab={activeTab} onSelect={setActiveTab} dimmed={isSettingsOpen} />

                    <button
                        type="button"
                        onClick={toggleSettings}
                        aria-label={isSettingsOpen ? "Fechar configurações" : "Abrir configurações"}
                        aria-pressed={isSettingsOpen}
                        title={isSettingsOpen ? "Voltar ao módulo" : "Configurações"}
                        className="absolute right-0 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,border-color,transform] outline-none hover:bg-(--surface-hover) active:scale-[0.92]"
                        style={{
                            background: isSettingsOpen ? "var(--surface-elevated)" : "transparent",
                            border: `1px solid ${isSettingsOpen ? "var(--rim-base)" : "transparent"}`,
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

                <div ref={tabContentRef} className="min-h-0 w-full flex-1">
                    {isSettingsOpen ? (
                        <SettingsModule />
                    ) : (
                        <>
                            {activeTab === "media" && <MediaModule />}
                            {activeTab === "shelf" && <ShelfModule />}
                            {activeTab === "focus" && <FocusModule />}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
