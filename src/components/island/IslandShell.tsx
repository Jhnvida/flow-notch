import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { useFocusStore } from "../../stores/useFocusStore";
import { getIslandDimensions, useIslandStore } from "../../stores/useIslandStore";
import { type MediaPayload, useMediaStore } from "../../stores/useMediaStore";
import { useShelfStore } from "../../stores/useShelfStore";
import { ISLAND_MOTION } from "../../styles/motion";
import type { IslandState, IslandTab } from "../../types";
import { CompactFocus } from "../modules/focus/CompactFocus";
import { FocusModule } from "../modules/focus/FocusModule";
import { CompactMedia } from "../modules/media/CompactMedia";
import { MediaModule } from "../modules/media/MediaModule";
import { ShelfModule } from "../modules/shelf/ShelfModule";
import { CompactDual } from "./CompactDual";
import { SegmentedTabs } from "./SegmentedTabs";

const HOVER_INTENT_MS = 200;
const COLLAPSE_GRACE_MS = 320;
const TAB_ORDER: Record<IslandTab, number> = {
    media: 0,
    shelf: 1,
    focus: 2,
};

export function IslandShell() {
    const state = useIslandStore((s) => s.state);
    const activeTab = useIslandStore((s) => s.activeTab);
    const compactSource = useIslandStore((s) => s.compactSource);
    const theme = useIslandStore((s) => s.theme);
    const expand = useIslandStore((s) => s.expand);
    const collapse = useIslandStore((s) => s.collapse);
    const setActiveTab = useIslandStore((s) => s.setActiveTab);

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

    const prevStateRef = useRef<IslandState>(state);
    const prevTabRef = useRef<IslandTab>(activeTab);
    const hasMountedRef = useRef(false);

    const specularXTo = useRef<gsap.QuickToFunc | null>(null);
    const specularYTo = useRef<gsap.QuickToFunc | null>(null);

    const dims = getIslandDimensions(state, activeTab, compactSource);

    const showAlbumBackdrop =
        Boolean(mediaHasSession && mediaThumbnail) &&
        ((state === "expanded" && activeTab === "media") ||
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

        return () => {
            cancelled = true;
            unlistenTheme?.();
            unlistenToggle?.();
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

            if (!hasMountedRef.current) {
                gsap.set(shell, {
                    width: dims.width,
                    height: dims.height,
                    borderRadius: dims.borderRadius,
                    scale: 1,
                });
                gsap.set(compactEl, {
                    autoAlpha: state === "compact" ? 1 : 0,
                    filter: "blur(0px)",
                });
                gsap.set(expandedEl, {
                    autoAlpha: state === "expanded" ? 1 : 0,
                });
                if (allLayers.length > 0) {
                    gsap.set(allLayers, {
                        autoAlpha: state === "expanded" ? 1 : 0,
                        y: 0,
                        scale: 1,
                        filter: "blur(0px)",
                    });
                }
                hasMountedRef.current = true;
                prevStateRef.current = state;
                return;
            }

            const prevState = prevStateRef.current;
            prevStateRef.current = state;

            morphTlRef.current?.kill();

            const tl = gsap.timeline({
                defaults: { overwrite: "auto" },
            });

            if (state === "expanded" && prevState !== "expanded") {
                if (prevState === "compact") {
                    tl.to(
                        compactEl,
                        {
                            autoAlpha: 0,
                            filter: "blur(3px)",
                            duration: 0.09,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    );
                } else {
                    tl.set(compactEl, { autoAlpha: 0 }, 0);
                }

                tl.set(expandedEl, { autoAlpha: 1 }, 0).to(
                    shell,
                    {
                        width: dims.width,
                        height: dims.height,
                        borderRadius: dims.borderRadius,
                        scale: 1,
                        duration: ISLAND_MOTION.shellExpand.duration,
                        ease: ISLAND_MOTION.shellExpand.ease,
                    },
                    0,
                );

                if (headerLayer) {
                    tl.fromTo(
                        headerLayer,
                        { autoAlpha: 0, y: -3, filter: "blur(2px)" },
                        {
                            autoAlpha: 1,
                            y: 0,
                            filter: "blur(0px)",
                            duration: ISLAND_MOTION.layerHeaderIn.duration,
                            ease: ISLAND_MOTION.layerHeaderIn.ease,
                        },
                        ISLAND_MOTION.layerHeaderIn.at,
                    );
                }

                if (bodyLayer) {
                    tl.fromTo(
                        bodyLayer,
                        { autoAlpha: 0, y: 7, scale: 0.975, filter: "blur(4px)" },
                        {
                            autoAlpha: 1,
                            y: 0,
                            scale: 1,
                            filter: "blur(0px)",
                            duration: ISLAND_MOTION.layerBodyIn.duration,
                            ease: ISLAND_MOTION.layerBodyIn.ease,
                        },
                        ISLAND_MOTION.layerBodyIn.at,
                    );
                }

                if (footerLayer) {
                    tl.fromTo(
                        footerLayer,
                        { autoAlpha: 0, y: 5, filter: "blur(2px)" },
                        {
                            autoAlpha: 1,
                            y: 0,
                            filter: "blur(0px)",
                            duration: ISLAND_MOTION.layerFooterIn.duration,
                            ease: ISLAND_MOTION.layerFooterIn.ease,
                        },
                        ISLAND_MOTION.layerFooterIn.at,
                    );
                }
            } else if (state !== "expanded" && prevState === "expanded") {
                if (allLayers.length > 0) {
                    tl.to(
                        allLayers,
                        {
                            autoAlpha: 0,
                            y: -3,
                            filter: "blur(3px)",
                            duration: ISLAND_MOTION.layersOut.duration,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    );
                }

                tl.set(expandedEl, { autoAlpha: 0 }, ISLAND_MOTION.layersOut.duration).to(
                    shell,
                    {
                        width: dims.width,
                        height: dims.height,
                        borderRadius: dims.borderRadius,
                        scale: 1,
                        duration: ISLAND_MOTION.shellCollapse.duration,
                        ease: ISLAND_MOTION.shellCollapse.ease,
                    },
                    0.03,
                );

                if (state === "compact") {
                    tl.fromTo(
                        compactEl,
                        { autoAlpha: 0, filter: "blur(3px)" },
                        {
                            autoAlpha: 1,
                            filter: "blur(0px)",
                            duration: 0.22,
                            ease: ISLAND_MOTION.shellCollapse.ease,
                        },
                        0.09,
                    );
                } else {
                    tl.set(compactEl, { autoAlpha: 0 }, 0);
                }
            } else {
                if (state === "compact") {
                    tl.to(
                        shell,
                        {
                            width: dims.width,
                            height: dims.height,
                            borderRadius: dims.borderRadius,
                            scale: 1,
                            duration: ISLAND_MOTION.shellResize.duration,
                            ease: ISLAND_MOTION.shellResize.ease,
                        },
                        0,
                    ).fromTo(
                        compactEl,
                        { autoAlpha: 0, filter: "blur(3px)" },
                        {
                            autoAlpha: 1,
                            filter: "blur(0px)",
                            duration: 0.22,
                            ease: ISLAND_MOTION.shellResize.ease,
                        },
                        0.06,
                    );
                } else {
                    tl.to(
                        compactEl,
                        {
                            autoAlpha: 0,
                            filter: "blur(3px)",
                            duration: 0.09,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    ).to(
                        shell,
                        {
                            width: dims.width,
                            height: dims.height,
                            borderRadius: dims.borderRadius,
                            scale: 1,
                            duration: ISLAND_MOTION.shellResize.duration,
                            ease: ISLAND_MOTION.shellResize.ease,
                        },
                        0.02,
                    );
                }
            }

            morphTlRef.current = tl;
        },
        {
            scope: shellRef,
            dependencies: [state, dims.width, dims.height, dims.borderRadius],
        },
    );

    useGSAP(
        () => {
            const content = tabContentRef.current;
            if (!content || state !== "expanded") {
                prevTabRef.current = activeTab;
                return;
            }

            const prevTab = prevTabRef.current;
            prevTabRef.current = activeTab;
            if (prevTab === activeTab) return;

            const direction = TAB_ORDER[activeTab] > TAB_ORDER[prevTab] ? 1 : -1;
            const targets = content.querySelectorAll('[data-layer="body"], [data-layer="footer"]');
            const animatedNodes = targets.length > 0 ? targets : content;

            gsap.fromTo(
                animatedNodes,
                {
                    autoAlpha: 0,
                    x: direction * 10,
                    filter: "blur(2px)",
                },
                {
                    autoAlpha: 1,
                    x: 0,
                    filter: "blur(0px)",
                    duration: ISLAND_MOTION.tabContent.duration,
                    stagger: ISLAND_MOTION.tabContent.stagger,
                    ease: ISLAND_MOTION.tabContent.ease,
                    overwrite: "auto",
                },
            );
        },
        { scope: shellRef, dependencies: [activeTab] },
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
            if (useIslandStore.getState().state === "expanded") {
                collapseTimerRef.current = window.setTimeout(() => {
                    useIslandStore.getState().collapse();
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
            if (e.key === "Escape" && useIslandStore.getState().state === "expanded") {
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
            if (shellRef.current) {
                gsap.to(shellRef.current, {
                    scale: ISLAND_MOTION.hoverBreath.scale,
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
                duration: 0.22,
                ease: "power2.out",
                overwrite: "auto",
            });
        }

        if (state !== "expanded" && shellRef.current) {
            gsap.to(shellRef.current, {
                scale: 1,
                duration: 0.22,
                ease: ISLAND_MOTION.hoverBreath.ease,
                overwrite: "auto",
            });
        }

        if (state === "expanded") {
            collapseTimerRef.current = window.setTimeout(() => {
                collapse();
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

    const handleClick = () => {
        if (state !== "expanded") {
            clearTimers();
            const targetTab = compactSource === "media" || compactSource === "focus" ? compactSource : undefined;
            expand(targetTab);
        }
    };

    return (
        <div
            ref={shellRef}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onMouseMove={handleMouseMove}
            onClick={handleClick}
            className="liquid-glass liquid-glass-morph relative overflow-hidden"
            style={{
                width: 104,
                height: 24,
                borderRadius: 12,
                cursor: state === "expanded" ? "default" : "pointer",
                borderColor: isShelfDragOver ? "var(--rim-top)" : undefined,
            }}
        >
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-500 ease-out"
                style={{ opacity: showAlbumBackdrop ? 1 : 0 }}
            >
                {mediaThumbnail && (
                    <img
                        src={mediaThumbnail}
                        alt=""
                        className="absolute inset-y-0 right-0 h-full w-[62%] object-cover"
                        style={{
                            opacity: state === "compact" ? 0.34 : theme === "crystal" ? 0.42 : 0.62,
                            WebkitMaskImage:
                                "linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.68) 45%, rgba(0,0,0,0.16) 78%, transparent 100%)",
                            maskImage:
                                "linear-gradient(to left, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.68) 45%, rgba(0,0,0,0.16) 78%, transparent 100%)",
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
                className="absolute inset-y-0 left-1/2 z-10 opacity-0"
                style={{
                    width: compactSource === "focus" ? 116 : compactSource === "both" ? 296 : 240,
                    marginLeft: compactSource === "focus" ? -58 : compactSource === "both" ? -148 : -120,
                    pointerEvents: state === "compact" ? "auto" : "none",
                    willChange: "opacity, filter",
                }}
            >
                {compactSource === "focus" && <CompactFocus />}
                {compactSource === "media" && <CompactMedia />}
                {compactSource === "both" && <CompactDual />}
            </div>

            <div
                ref={expandedContentRef}
                aria-hidden={state !== "expanded"}
                className="absolute top-0 left-1/2 -ml-50 z-10 flex h-44 w-100 flex-col p-4 opacity-0"
                style={{
                    pointerEvents: state === "expanded" ? "auto" : "none",
                    willChange: "opacity",
                }}
            >
                <div data-layer="header" className="mb-3.5 flex h-7.5 shrink-0 items-center justify-center">
                    <SegmentedTabs activeTab={activeTab} onSelect={setActiveTab} />
                </div>

                <div ref={tabContentRef} className="h-25 w-full shrink-0">
                    {activeTab === "media" && <MediaModule />}
                    {activeTab === "shelf" && <ShelfModule />}
                    {activeTab === "focus" && <FocusModule />}
                </div>
            </div>
        </div>
    );
}
