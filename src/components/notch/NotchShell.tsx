import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { EASE_FLUID, getAnchorOffset, ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { AnchorPosition } from "../../types";
import { logIpcError } from "../../utils/ipc";
import {
    buildNotchMetrics,
    computeBoxPosition,
    findNearestAnchor,
    getTransformOrigin,
} from "./notchGeometry";

const HOVER_INTENT_MS = 165;
const COLLAPSE_GRACE_MS = 300;

export interface LogicalRect {
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
}

interface NotchShellProps {
    id: string;
    anchor: AnchorPosition;
    expanded: boolean;
    width: number;
    height: number;
    collapsedWidth: number;
    collapsedHeight: number;
    preventAutoCollapse?: boolean;
    highlightBorder?: boolean;
    collapsedAriaLabel?: string;
    backdrop?: ReactNode;
    collapsedContent: ReactNode;
    expandedContent: ReactNode;
    onExpand: () => void;
    onCollapse: () => void;
    onAnchorChange: (anchor: AnchorPosition) => void;
    onRectChange: (rect: LogicalRect) => void;
}

export function NotchShell({
    id,
    anchor,
    expanded,
    width,
    height,
    collapsedWidth,
    collapsedHeight,
    preventAutoCollapse = false,
    highlightBorder = false,
    collapsedAriaLabel = "Expandir FlowNotch",
    backdrop,
    collapsedContent,
    expandedContent,
    onExpand,
    onCollapse,
    onAnchorChange,
    onRectChange,
}: NotchShellProps) {
    const wrapperRef = useRef<HTMLDivElement>(null);
    const bodyRef = useRef<HTMLDivElement>(null);
    const rimPathRef = useRef<SVGPathElement>(null);
    const rimSvgRef = useRef<SVGSVGElement>(null);
    const collapsedLayerRef = useRef<HTMLDivElement>(null);
    const expandedLayerRef = useRef<HTMLDivElement>(null);

    const hoverTimerRef = useRef<number | null>(null);
    const collapseTimerRef = useRef<number | null>(null);
    const morphTlRef = useRef<gsap.core.Timeline | null>(null);
    const animDimsRef = useRef({ w: width, h: height, r: expanded ? 24 : 12, x: 0, y: 0 });
    const hasMountedRef = useRef(false);
    const prevExpandedRef = useRef(expanded);

    const [viewport, setViewport] = useState(() => ({
        w: window.innerWidth,
        h: window.innerHeight,
    }));
    const [isDragging, setIsDragging] = useState(false);
    const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const dragOriginRef = useRef<{ startX: number; startY: number; pointerId: number; active: boolean } | null>(null);
    const didDragRef = useRef(false);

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
        const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener("resize", onResize);
        return () => {
            window.removeEventListener("resize", onResize);
            clearTimers();
            if (dragOriginRef.current?.active) {
                dragOriginRef.current = null;
                void invoke("pill_set_dragging", { dragging: false }).catch((err) =>
                    logIpcError("pill_set_dragging(unmount)", err),
                );
            }
        };
    }, []);

    const targetRadius = expanded ? 24 : 12;
    const targetMetrics = buildNotchMetrics(anchor, width, height, targetRadius, isDragging);
    const pos = computeBoxPosition(anchor, targetMetrics.boxW, targetMetrics.boxH, viewport.w, viewport.h);

    useEffect(() => {
        onRectChange({
            id,
            x: pos.x + targetMetrics.padLeft + dragOffset.x,
            y: pos.y + targetMetrics.padTop + dragOffset.y,
            width,
            height,
        });
    }, [
        id,
        pos.x,
        pos.y,
        targetMetrics.padLeft,
        targetMetrics.padTop,
        dragOffset.x,
        dragOffset.y,
        width,
        height,
        onRectChange,
    ]);

    const applyGeometryToDom = (
        w: number,
        h: number,
        r: number,
        x: number,
        y: number,
        currentAnchor: AnchorPosition,
        dragging: boolean,
    ) => {
        const wrapper = wrapperRef.current;
        const body = bodyRef.current;
        if (!wrapper || !body) return;
        const m = buildNotchMetrics(currentAnchor, w, h, r, dragging);
        wrapper.style.width = `${m.boxW}px`;
        wrapper.style.height = `${m.boxH}px`;
        wrapper.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        body.style.width = `${m.boxW}px`;
        body.style.height = `${m.boxH}px`;

        if (dragging) {
            body.style.clipPath = "none";
            body.style.borderRadius = "20px";
            if (rimSvgRef.current) rimSvgRef.current.style.opacity = "0";
        } else {
            body.style.clipPath = `path("${m.pathD}")`;
            body.style.borderRadius = "0px";
            if (rimSvgRef.current && rimPathRef.current) {
                rimSvgRef.current.setAttribute("width", String(m.boxW));
                rimSvgRef.current.setAttribute("height", String(m.boxH));
                rimSvgRef.current.setAttribute("viewBox", `0 0 ${m.boxW} ${m.boxH}`);
                rimPathRef.current.setAttribute("d", m.pathD);
                rimSvgRef.current.style.opacity = "1";
            }
        }
    };

    useEffect(() => {
        if (!isDragging) return;
        const wrapper = wrapperRef.current;
        if (!wrapper) return;
        wrapper.style.transform = `translate3d(${pos.x + dragOffset.x}px, ${pos.y + dragOffset.y}px, 0)`;
    }, [isDragging, pos.x, pos.y, dragOffset.x, dragOffset.y]);

    useGSAP(
        () => {
            const body = bodyRef.current;
            const collapsedEl = collapsedLayerRef.current;
            const expandedEl = expandedLayerRef.current;
            if (!body || !collapsedEl || !expandedEl) return;

            const headerLayer = expandedEl.querySelector('[data-layer="header"]');
            const bodyLayer = expandedEl.querySelector('[data-layer="body"]');
            const footerLayer = expandedEl.querySelector('[data-layer="footer"]');
            const allLayers = [headerLayer, bodyLayer, footerLayer].filter(Boolean);
            const anchorVec = getAnchorOffset(anchor);

            if (!hasMountedRef.current) {
                animDimsRef.current = { w: width, h: height, r: targetRadius, x: pos.x, y: pos.y };
                applyGeometryToDom(width, height, targetRadius, pos.x, pos.y, anchor, isDragging);
                gsap.set(collapsedEl, { autoAlpha: expanded ? 0 : 1, scale: 1 });
                gsap.set(expandedEl, { autoAlpha: expanded ? 1 : 0, scale: 1 });
                if (allLayers.length > 0) {
                    gsap.set(allLayers, { clearProps: "opacity,visibility,transform" });
                }
                hasMountedRef.current = true;
                prevExpandedRef.current = expanded;
                return;
            }

            if (isDragging) {
                animDimsRef.current = {
                    w: width,
                    h: height,
                    r: targetRadius,
                    x: pos.x + dragOffset.x,
                    y: pos.y + dragOffset.y,
                };
                applyGeometryToDom(
                    width,
                    height,
                    targetRadius,
                    pos.x + dragOffset.x,
                    pos.y + dragOffset.y,
                    anchor,
                    true,
                );
                return;
            }

            const prevExpanded = prevExpandedRef.current;
            prevExpandedRef.current = expanded;

            morphTlRef.current?.kill();
            gsap.killTweensOf([animDimsRef.current, body, collapsedEl, expandedEl, ...allLayers]);

            const reduced = prefersReducedMotion();
            const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
            const syncShape = () => {
                applyGeometryToDom(
                    animDimsRef.current.w,
                    animDimsRef.current.h,
                    animDimsRef.current.r,
                    animDimsRef.current.x,
                    animDimsRef.current.y,
                    anchor,
                    false,
                );
            };

            if (expanded && !prevExpanded) {
                const dur = motionDuration(ISLAND_MOTION.shellExpand.duration);
                tl.to(
                    collapsedEl,
                    {
                        autoAlpha: 0,
                        duration: motionDuration(ISLAND_MOTION.layersOut.duration),
                        ease: ISLAND_MOTION.layersOut.ease,
                    },
                    0,
                )
                    .to(
                        animDimsRef.current,
                        {
                            w: width,
                            h: height,
                            r: targetRadius,
                            x: pos.x,
                            y: pos.y,
                            duration: dur,
                            ease: ISLAND_MOTION.shellExpand.ease,
                            onUpdate: syncShape,
                        },
                        0,
                    )
                    .to(body, { scaleX: 1, scaleY: 1, duration: motionDuration(0.16), ease: EASE_FLUID }, 0);

                if (allLayers.length > 0) {
                    tl.set(expandedEl, { autoAlpha: 1, scale: 1 }, 0);
                    const inDur = motionDuration(ISLAND_MOTION.layerIn.duration);
                    const inAt = reduced ? 0 : ISLAND_MOTION.layerIn.at;
                    tl.fromTo(
                        allLayers,
                        {
                            autoAlpha: 0,
                            x: reduced ? 0 : anchorVec.x,
                            y: reduced ? 0 : anchorVec.y,
                        },
                        {
                            autoAlpha: 1,
                            x: 0,
                            y: 0,
                            clearProps: "opacity,visibility,transform",
                            duration: inDur,
                            ease: ISLAND_MOTION.layerIn.ease,
                        },
                        inAt,
                    );
                } else {
                    tl.fromTo(
                        expandedEl,
                        { autoAlpha: 0 },
                        {
                            autoAlpha: 1,
                            duration: motionDuration(ISLAND_MOTION.layerIn.duration),
                            ease: ISLAND_MOTION.layerIn.ease,
                        },
                        reduced ? 0 : ISLAND_MOTION.layerIn.at,
                    );
                }
            } else if (!expanded && prevExpanded) {
                const outDur = motionDuration(ISLAND_MOTION.layersOut.duration);
                const dur = motionDuration(ISLAND_MOTION.shellCollapse.duration);

                if (allLayers.length > 0) {
                    tl.to(
                        allLayers,
                        {
                            autoAlpha: 0,
                            x: reduced ? 0 : anchorVec.x * 0.4,
                            y: reduced ? 0 : anchorVec.y * 0.4,
                            duration: outDur,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    )
                        .set(expandedEl, { autoAlpha: 0 }, outDur)
                        .set(allLayers, { clearProps: "opacity,visibility,transform" }, outDur);
                } else {
                    tl.to(expandedEl, { autoAlpha: 0, duration: outDur, ease: ISLAND_MOTION.layersOut.ease }, 0);
                }

                tl.to(
                    animDimsRef.current,
                    {
                        w: width,
                        h: height,
                        r: targetRadius,
                        x: pos.x,
                        y: pos.y,
                        duration: dur,
                        ease: ISLAND_MOTION.shellCollapse.ease,
                        onUpdate: syncShape,
                    },
                    reduced ? 0 : 0.015,
                )
                    .to(body, { scaleX: 1, scaleY: 1, duration: motionDuration(0.16), ease: EASE_FLUID }, 0)
                    .fromTo(
                        collapsedEl,
                        { autoAlpha: 0 },
                        {
                            autoAlpha: 1,
                            duration: motionDuration(0.2),
                            ease: ISLAND_MOTION.layerIn.ease,
                        },
                        reduced ? 0 : 0.1,
                    );
            } else {
                const dur = motionDuration(ISLAND_MOTION.shellResize.duration);
                tl.set(collapsedEl, { autoAlpha: expanded ? 0 : 1, scale: 1 }, 0)
                    .set(expandedEl, { autoAlpha: expanded ? 1 : 0, scale: 1 }, 0)
                    .to(body, { scaleX: 1, scaleY: 1, duration: motionDuration(0.16), ease: EASE_FLUID }, 0)
                    .to(
                        animDimsRef.current,
                        {
                            w: width,
                            h: height,
                            r: targetRadius,
                            x: pos.x,
                            y: pos.y,
                            duration: dur,
                            ease: ISLAND_MOTION.shellResize.ease,
                            onUpdate: syncShape,
                        },
                        0,
                    );
                if (allLayers.length > 0) {
                    tl.set(allLayers, { clearProps: "opacity,visibility,transform" }, 0);
                }
            }

            syncShape();
            morphTlRef.current = tl;
        },
        {
            scope: wrapperRef,
            dependencies: [expanded, width, height, targetRadius, pos.x, pos.y, anchor, isDragging],
        },
    );

    const handleMouseEnter = () => {
        if (isDragging) return;
        clearTimers();
        if (!expanded) {
            hoverTimerRef.current = window.setTimeout(() => {
                onExpand();
            }, HOVER_INTENT_MS);
        }
    };

    const handleMouseLeave = () => {
        if (isDragging) return;
        clearTimers();
        if (expanded && !preventAutoCollapse) {
            collapseTimerRef.current = window.setTimeout(() => {
                onCollapse();
            }, COLLAPSE_GRACE_MS);
        }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        const target = e.target as HTMLElement;
        if (target.closest('button, [role="slider"], [role="switch"], input, a, [data-no-window-drag]')) {
            return;
        }
        clearTimers();
        dragOriginRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            pointerId: e.pointerId,
            active: false,
        };
        try {
            e.currentTarget.setPointerCapture(e.pointerId);
        } catch {}
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const origin = dragOriginRef.current;
        if (!origin) return;

        const dx = e.clientX - origin.startX;
        const dy = e.clientY - origin.startY;

        if (!origin.active && Math.hypot(dx, dy) >= 6) {
            origin.active = true;
            didDragRef.current = true;
            setIsDragging(true);
            clearTimers();
            void invoke("pill_set_dragging", { dragging: true }).catch((err) =>
                logIpcError("pill_set_dragging(true)", err),
            );
            if (bodyRef.current && !prefersReducedMotion()) {
                gsap.to(bodyRef.current, {
                    scaleX: ISLAND_MOTION.dragLift.scale,
                    scaleY: ISLAND_MOTION.dragLift.scale,
                    duration: ISLAND_MOTION.dragLift.duration,
                    ease: ISLAND_MOTION.dragLift.ease,
                    overwrite: "auto",
                });
            }
        }

        if (origin.active) {
            setDragOffset({ x: dx, y: dy });
        }
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
        const origin = dragOriginRef.current;
        if (!origin) return;
        dragOriginRef.current = null;
        try {
            e.currentTarget.releasePointerCapture(origin.pointerId);
        } catch {}

        if (origin.active) {
            animDimsRef.current.x = pos.x + dragOffset.x;
            animDimsRef.current.y = pos.y + dragOffset.y;
            setIsDragging(false);
            setDragOffset({ x: 0, y: 0 });
            void invoke("pill_set_dragging", { dragging: false }).catch((err) =>
                logIpcError("pill_set_dragging(false)", err),
            );

            if (!cancelled) {
                const nearest = findNearestAnchor(e.clientX, e.clientY, viewport.w, viewport.h);
                if (nearest !== anchor) {
                    onAnchorChange(nearest);
                }
                if (expanded) {
                    onCollapse();
                }
            }

            if (bodyRef.current) {
                gsap.to(bodyRef.current, {
                    scaleX: 1,
                    scaleY: 1,
                    duration: motionDuration(ISLAND_MOTION.landingSettle.duration),
                    ease: ISLAND_MOTION.landingSettle.ease,
                    overwrite: "auto",
                });
            }
        }
    };

    const handleClick = () => {
        if (didDragRef.current) {
            didDragRef.current = false;
            return;
        }
        if (!expanded) {
            clearTimers();
            onExpand();
        }
    };

    const handleCollapsedKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!expanded && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            clearTimers();
            onExpand();
        }
    };

    return (
        <div
            ref={wrapperRef}
            className="fixed top-0 left-0"
            style={{
                width: targetMetrics.boxW,
                height: targetMetrics.boxH,
                willChange: "transform",
                filter: "drop-shadow(var(--notch-drop-shadow))",
                zIndex: isDragging ? 50 : expanded ? 30 : 20,
            }}
        >
                <div
                    ref={bodyRef}
                    role={!expanded ? "button" : undefined}
                    tabIndex={!expanded ? 0 : undefined}
                    aria-label={!expanded ? collapsedAriaLabel : undefined}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={(e) => finishDrag(e, false)}
                    onPointerCancel={(e) => finishDrag(e, true)}
                    onMouseEnter={handleMouseEnter}
                    onMouseLeave={handleMouseLeave}
                    onClick={handleClick}
                    onKeyDown={handleCollapsedKeyDown}
                    className="notch-surface liquid-glass-morph relative overflow-hidden"
                    style={{
                        width: targetMetrics.boxW,
                        height: targetMetrics.boxH,
                        transformOrigin: getTransformOrigin(anchor),
                        cursor: isDragging ? "grabbing" : expanded ? "default" : "pointer",
                    }}
                >
                    {backdrop}

                    <div
                        className="relative z-10 h-full w-full"
                        style={{
                            paddingLeft: targetMetrics.padLeft,
                            paddingTop: targetMetrics.padTop,
                        }}
                    >
                        <div className="relative overflow-hidden" style={{ width, height }}>
                            <div
                                ref={collapsedLayerRef}
                                aria-hidden={expanded}
                                inert={expanded}
                                className="absolute top-0 left-0 z-10 flex items-center justify-center"
                                style={{
                                    width: collapsedWidth,
                                    height: collapsedHeight,
                                    pointerEvents: expanded ? "none" : "auto",
                                }}
                            >
                                {collapsedContent}
                            </div>

                            <div
                                ref={expandedLayerRef}
                                aria-hidden={!expanded}
                                inert={!expanded}
                                className="absolute inset-0 z-10 p-3.5"
                                style={{
                                    pointerEvents: expanded ? "auto" : "none",
                                }}
                            >
                                {expandedContent}
                            </div>
                        </div>
                    </div>

                    <svg
                        ref={rimSvgRef}
                        aria-hidden="true"
                        width={targetMetrics.boxW}
                        height={targetMetrics.boxH}
                        viewBox={`0 0 ${targetMetrics.boxW} ${targetMetrics.boxH}`}
                        className="pointer-events-none absolute inset-0 z-20"
                    >
                        <defs>
                            <linearGradient id="notch-glass-rim" x1="0%" y1="0%" x2="0%" y2="100%">
                                <stop offset="0%" stopColor="var(--glass-rim-start)" />
                                <stop offset="48%" stopColor="var(--glass-rim-mid)" />
                                <stop offset="100%" stopColor="var(--glass-rim-end)" />
                            </linearGradient>
                        </defs>
                        <path
                            ref={rimPathRef}
                            d={targetMetrics.pathD}
                            fill="none"
                            stroke={highlightBorder ? "var(--rim-top)" : "url(#notch-glass-rim)"}
                            strokeWidth={expanded ? 1.35 : 1.15}
                            style={{ transition: "stroke var(--dur-fast) var(--ease-snap)" }}
                        />
                    </svg>
            </div>
        </div>
    );
}
