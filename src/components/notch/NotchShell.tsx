import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { PillId } from "../../stores/usePillsStore";
import {
    EASE_MORPH,
    EASE_SNAP,
    getAnchorOffset,
    getMorphSquash,
    ISLAND_MOTION,
    motionDuration,
    prefersReducedMotion,
} from "../../styles/motion";
import type { AnchorPosition } from "../../types";

const EAR_SIZE = 12;
const HOVER_INTENT_MS = 130;
const COLLAPSE_GRACE_MS = 300;

export interface LogicalRect {
    id: PillId;
    x: number;
    y: number;
    width: number;
    height: number;
}

const ALL_ANCHORS: AnchorPosition[] = [
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
];

interface NotchBoxMetrics {
    boxW: number;
    boxH: number;
    padLeft: number;
    padTop: number;
    pathD: string;
}

function buildNotchMetrics(
    anchor: AnchorPosition,
    w: number,
    h: number,
    r: number,
    dragging: boolean,
    earStart = true,
    earEnd = true,
): NotchBoxMetrics {
    if (dragging) {
        return {
            boxW: w,
            boxH: h,
            padLeft: 0,
            padTop: 0,
            pathD: "",
        };
    }

    const e = EAR_SIZE;
    const cr = Math.min(r, w / 2 - 1, h / 2 - 1);
    const joinR = Math.min(6, cr);

    switch (anchor) {
        case "top-center": {
            const eL = earStart ? e : 0;
            const eR = earEnd ? e : 0;
            const rL = earStart ? cr : joinR;
            const rR = earEnd ? cr : joinR;
            const boxW = w + eL + eR;
            const startSeg = eL > 0 ? `M 0 0 A ${eL} ${eL} 0 0 1 ${eL} ${eL}` : `M 0 0`;
            const endSeg = eR > 0 ? `L ${eL + w} ${eR} A ${eR} ${eR} 0 0 1 ${boxW} 0 Z` : `L ${boxW} 0 Z`;
            const pathD = `${startSeg} L ${eL} ${h - rL} A ${rL} ${rL} 0 0 0 ${eL + rL} ${h} L ${eL + w - rR} ${h} A ${rR} ${rR} 0 0 0 ${eL + w} ${h - rR} ${endSeg}`;
            return { boxW, boxH: h, padLeft: eL, padTop: 0, pathD };
        }
        case "bottom-center": {
            const eL = earStart ? e : 0;
            const eR = earEnd ? e : 0;
            const rL = earStart ? cr : joinR;
            const rR = earEnd ? cr : joinR;
            const boxW = w + eL + eR;
            const startSeg = eL > 0 ? `M 0 ${h} A ${eL} ${eL} 0 0 0 ${eL} ${h - eL}` : `M 0 ${h}`;
            const endSeg = eR > 0 ? `L ${eL + w} ${h - eR} A ${eR} ${eR} 0 0 0 ${boxW} ${h} Z` : `L ${boxW} ${h} Z`;
            const pathD = `${startSeg} L ${eL} ${rL} A ${rL} ${rL} 0 0 1 ${eL + rL} 0 L ${eL + w - rR} 0 A ${rR} ${rR} 0 0 1 ${eL + w} ${rR} ${endSeg}`;
            return { boxW, boxH: h, padLeft: eL, padTop: 0, pathD };
        }
        case "center-left": {
            const eT = earStart ? e : 0;
            const eB = earEnd ? e : 0;
            const rT = earStart ? cr : joinR;
            const rB = earEnd ? cr : joinR;
            const boxH = h + eT + eB;
            const startSeg = eT > 0 ? `M 0 0 A ${eT} ${eT} 0 0 0 ${eT} ${eT}` : `M 0 0`;
            const endSeg = eB > 0 ? `L ${eB} ${eT + h} A ${eB} ${eB} 0 0 0 0 ${boxH} Z` : `L 0 ${boxH} Z`;
            const pathD = `${startSeg} L ${w - rT} ${eT} A ${rT} ${rT} 0 0 1 ${w} ${eT + rT} L ${w} ${eT + h - rB} A ${rB} ${rB} 0 0 1 ${w - rB} ${eT + h} ${endSeg}`;
            return { boxW: w, boxH, padLeft: 0, padTop: eT, pathD };
        }
        case "center-right": {
            const eT = earStart ? e : 0;
            const eB = earEnd ? e : 0;
            const rT = earStart ? cr : joinR;
            const rB = earEnd ? cr : joinR;
            const boxH = h + eT + eB;
            const startSeg = eT > 0 ? `M ${w} 0 A ${eT} ${eT} 0 0 1 ${w - eT} ${eT}` : `M ${w} 0`;
            const endSeg = eB > 0 ? `L ${w - eB} ${eT + h} A ${eB} ${eB} 0 0 1 ${w} ${boxH} Z` : `L ${w} ${boxH} Z`;
            const pathD = `${startSeg} L ${rT} ${eT} A ${rT} ${rT} 0 0 0 0 ${eT + rT} L 0 ${eT + h - rB} A ${rB} ${rB} 0 0 0 ${rB} ${eT + h} ${endSeg}`;
            return { boxW: w, boxH, padLeft: 0, padTop: eT, pathD };
        }
        case "top-left": {
            const eR = earEnd ? e : 0;
            const rR = earEnd ? cr : joinR;
            const boxW = w + eR;
            const boxH = h + e;
            const rightTop = eR > 0 ? `L ${boxW} 0 A ${eR} ${eR} 0 0 0 ${w} ${eR}` : `L ${w} 0`;
            const pathD = `M 0 0 ${rightTop} L ${w} ${h - rR} A ${rR} ${rR} 0 0 1 ${w - rR} ${h} L ${e} ${h} A ${e} ${e} 0 0 0 0 ${boxH} Z`;
            return { boxW, boxH, padLeft: 0, padTop: 0, pathD };
        }
        case "top-right": {
            const eL = earStart ? e : 0;
            const rL = earStart ? cr : joinR;
            const boxW = w + eL;
            const boxH = h + e;
            const leftTop = eL > 0 ? `L ${eL} ${eL} A ${eL} ${eL} 0 0 0 0 0 Z` : `L 0 0 Z`;
            const pathD = `M 0 0 L ${boxW} 0 L ${boxW} ${boxH} A ${e} ${e} 0 0 0 ${boxW - e} ${h} L ${eL + rL} ${h} A ${rL} ${rL} 0 0 1 ${eL} ${h - rL} ${leftTop}`;
            return { boxW, boxH, padLeft: eL, padTop: 0, pathD };
        }
        case "bottom-left": {
            const eR = earEnd ? e : 0;
            const rR = earEnd ? cr : joinR;
            const boxW = w + eR;
            const boxH = h + e;
            const rightBot = eR > 0 ? `L ${w} ${h} A ${eR} ${eR} 0 0 0 ${boxW} ${boxH}` : `L ${w} ${boxH}`;
            const pathD = `M 0 0 A ${e} ${e} 0 0 0 ${e} ${e} L ${w - rR} ${e} A ${rR} ${rR} 0 0 1 ${w} ${e + rR} ${rightBot} L 0 ${boxH} Z`;
            return { boxW, boxH, padLeft: 0, padTop: e, pathD };
        }
        case "bottom-right": {
            const eL = earStart ? e : 0;
            const rL = earStart ? cr : joinR;
            const boxW = w + eL;
            const boxH = h + e;
            const leftBot = eL > 0 ? `L ${eL} ${h} A ${eL} ${eL} 0 0 1 0 ${boxH}` : `L 0 ${boxH}`;
            const pathD = `M ${boxW} 0 A ${e} ${e} 0 0 1 ${boxW - e} ${e} L ${eL + rL} ${e} A ${rL} ${rL} 0 0 0 ${eL} ${e + rL} ${leftBot} L ${boxW} ${boxH} Z`;
            return { boxW, boxH, padLeft: eL, padTop: e, pathD };
        }
    }
}

function computeBoxPosition(
    anchor: AnchorPosition,
    boxW: number,
    boxH: number,
    viewportW: number,
    viewportH: number,
): { x: number; y: number } {
    let x = 0;
    if (anchor.endsWith("-left")) {
        x = 0;
    } else if (anchor.endsWith("-right")) {
        x = Math.max(0, viewportW - boxW);
    } else {
        x = Math.max(0, (viewportW - boxW) / 2);
    }

    let y = 0;
    if (anchor.startsWith("top-")) {
        y = 0;
    } else if (anchor.startsWith("bottom-")) {
        y = Math.max(0, viewportH - boxH);
    } else {
        y = Math.max(0, (viewportH - boxH) / 2);
    }

    return { x: Math.round(x), y: Math.round(y) };
}

function findNearestAnchor(clientX: number, clientY: number, viewportW: number, viewportH: number): AnchorPosition {
    let best: AnchorPosition = "top-center";
    let bestDist = Number.POSITIVE_INFINITY;

    for (const anchor of ALL_ANCHORS) {
        const ax = anchor.endsWith("-left") ? 0 : anchor.endsWith("-right") ? viewportW : viewportW / 2;
        const ay = anchor.startsWith("top-") ? 0 : anchor.startsWith("bottom-") ? viewportH : viewportH / 2;
        const dist = Math.hypot(clientX - ax, clientY - ay);
        if (dist < bestDist) {
            bestDist = dist;
            best = anchor;
        }
    }

    return best;
}

function getTransformOrigin(anchor: AnchorPosition): string {
    switch (anchor) {
        case "top-left":
            return "top left";
        case "top-center":
            return "top center";
        case "top-right":
            return "top right";
        case "center-left":
            return "center left";
        case "center-right":
            return "center right";
        case "bottom-left":
            return "bottom left";
        case "bottom-center":
            return "bottom center";
        case "bottom-right":
            return "bottom right";
    }
}

export function getNotchBoxDimensions(
    anchor: AnchorPosition,
    w: number,
    h: number,
    dragging = false,
    earStart = true,
    earEnd = true,
): { boxW: number; boxH: number; padLeft: number; padTop: number } {
    const m = buildNotchMetrics(anchor, w, h, 14, dragging, earStart, earEnd);
    return { boxW: m.boxW, boxH: m.boxH, padLeft: m.padLeft, padTop: m.padTop };
}

interface NotchShellProps {
    id: PillId;
    anchor: AnchorPosition;
    visualAnchor?: AnchorPosition;
    earStart?: boolean;
    earEnd?: boolean;
    positionOverride?: { x: number; y: number };
    expanded: boolean;
    width: number;
    height: number;
    collapsedWidth: number;
    collapsedHeight: number;
    preventAutoCollapse?: boolean;
    highlightBorder?: boolean;
    pulseKey?: number;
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
    visualAnchor,
    earStart = true,
    earEnd = true,
    positionOverride,
    expanded,
    width,
    height,
    collapsedWidth,
    collapsedHeight,
    preventAutoCollapse = false,
    highlightBorder = false,
    pulseKey = 0,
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
    const animDimsRef = useRef({ w: width, h: height, r: expanded ? 18 : 14, x: 0, y: 0 });
    const hasMountedRef = useRef(false);
    const prevExpandedRef = useRef(expanded);
    const prevPulseKeyRef = useRef(pulseKey);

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
        };
    }, []);

    const shapeAnchor = visualAnchor ?? anchor;
    const targetRadius = expanded ? 18 : 14;
    const targetMetrics = buildNotchMetrics(shapeAnchor, width, height, targetRadius, isDragging, earStart, earEnd);
    const pos =
        positionOverride ??
        computeBoxPosition(shapeAnchor, targetMetrics.boxW, targetMetrics.boxH, viewport.w, viewport.h);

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
        eStart: boolean,
        eEnd: boolean,
    ) => {
        const wrapper = wrapperRef.current;
        const body = bodyRef.current;
        if (!wrapper || !body) return;
        const m = buildNotchMetrics(currentAnchor, w, h, r, dragging, eStart, eEnd);
        wrapper.style.width = `${m.boxW}px`;
        wrapper.style.height = `${m.boxH}px`;
        wrapper.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        body.style.width = `${m.boxW}px`;
        body.style.height = `${m.boxH}px`;

        if (dragging) {
            body.style.clipPath = "none";
            body.style.borderRadius = "16px";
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

    useEffect(() => {
        if (pulseKey === prevPulseKeyRef.current) return;
        prevPulseKeyRef.current = pulseKey;
        if (!bodyRef.current || prefersReducedMotion()) return;
        gsap.timeline({ defaults: { overwrite: "auto" } })
            .to(bodyRef.current, { scaleX: 1.016, scaleY: 1.016, duration: 0.075, ease: EASE_SNAP })
            .to(bodyRef.current, { scaleX: 1, scaleY: 1, duration: 0.16, ease: EASE_MORPH });
    }, [pulseKey]);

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
            const anchorVec = getAnchorOffset(shapeAnchor);

            if (!hasMountedRef.current) {
                animDimsRef.current = { w: width, h: height, r: targetRadius, x: pos.x, y: pos.y };
                applyGeometryToDom(
                    width,
                    height,
                    targetRadius,
                    pos.x,
                    pos.y,
                    shapeAnchor,
                    isDragging,
                    earStart,
                    earEnd,
                );
                gsap.set(collapsedEl, { autoAlpha: expanded ? 0 : 1, scale: 1 });
                gsap.set(expandedEl, { autoAlpha: expanded ? 1 : 0, scale: 1 });
                if (allLayers.length > 0) {
                    gsap.set(allLayers, { autoAlpha: expanded ? 1 : 0, x: 0, y: 0, scale: 1 });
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
                    shapeAnchor,
                    true,
                    earStart,
                    earEnd,
                );
                return;
            }

            const prevExpanded = prevExpandedRef.current;
            prevExpandedRef.current = expanded;

            morphTlRef.current?.kill();
            gsap.killTweensOf([animDimsRef.current, collapsedEl, expandedEl, ...allLayers]);

            const reduced = prefersReducedMotion();
            const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
            const syncShape = () => {
                applyGeometryToDom(
                    animDimsRef.current.w,
                    animDimsRef.current.h,
                    animDimsRef.current.r,
                    animDimsRef.current.x,
                    animDimsRef.current.y,
                    shapeAnchor,
                    false,
                    earStart,
                    earEnd,
                );
            };

            if (expanded && !prevExpanded) {
                const dur = motionDuration(ISLAND_MOTION.shellExpand.duration);
                tl.to(
                    collapsedEl,
                    {
                        autoAlpha: 0,
                        scale: reduced ? 1 : 0.96,
                        duration: motionDuration(0.075),
                        ease: ISLAND_MOTION.layersOut.ease,
                    },
                    0,
                ).to(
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
                );

                if (!reduced) {
                    const squash = getMorphSquash(shapeAnchor, true);
                    tl.to(
                        body,
                        {
                            scaleX: squash.scaleX,
                            scaleY: squash.scaleY,
                            duration: dur * 0.35,
                            ease: EASE_SNAP,
                        },
                        0,
                    ).to(
                        body,
                        {
                            scaleX: 1,
                            scaleY: 1,
                            duration: dur * 0.72,
                            ease: EASE_MORPH,
                        },
                        dur * 0.3,
                    );
                } else {
                    tl.to(body, { scaleX: 1, scaleY: 1, duration: dur, ease: EASE_SNAP }, 0);
                }

                if (allLayers.length > 0) {
                    tl.set(expandedEl, { autoAlpha: 1, scale: 1 }, 0);

                    const animateLayerIn = (
                        el: Element | null,
                        offsetX: number,
                        offsetY: number,
                        startScale: number,
                        layerDur: number,
                        at: number,
                        ease: gsap.EaseFunction | string,
                    ) => {
                        if (!el) return;
                        const currentOpacity = Number(gsap.getProperty(el, "opacity")) || 0;
                        const d = motionDuration(layerDur);
                        if (reduced || currentOpacity > 0.15) {
                            tl.to(
                                el,
                                { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: d, ease },
                                reduced ? 0 : at * 0.5,
                            );
                        } else {
                            tl.fromTo(
                                el,
                                { autoAlpha: 0, x: offsetX, y: offsetY, scale: startScale },
                                { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: d, ease },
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
                        0.985,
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
                } else {
                    tl.fromTo(
                        expandedEl,
                        { autoAlpha: 0, scale: reduced ? 1 : 0.97 },
                        {
                            autoAlpha: 1,
                            scale: 1,
                            clearProps: "transform",
                            duration: motionDuration(0.2),
                            ease: ISLAND_MOTION.layerBodyIn.ease,
                        },
                        reduced ? 0 : 0.045,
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
                            x: reduced ? 0 : anchorVec.x * 0.3,
                            y: reduced ? 0 : anchorVec.y * 0.3,
                            duration: outDur,
                            ease: ISLAND_MOTION.layersOut.ease,
                        },
                        0,
                    ).set(expandedEl, { autoAlpha: 0 }, outDur);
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
                );

                if (!reduced) {
                    const squash = getMorphSquash(shapeAnchor, false);
                    tl.to(
                        body,
                        {
                            scaleX: squash.scaleX,
                            scaleY: squash.scaleY,
                            duration: dur * 0.36,
                            ease: EASE_SNAP,
                        },
                        0.015,
                    ).to(
                        body,
                        {
                            scaleX: 1,
                            scaleY: 1,
                            duration: dur * 0.68,
                            ease: EASE_MORPH,
                        },
                        0.015 + dur * 0.32,
                    );
                } else {
                    tl.to(body, { scaleX: 1, scaleY: 1, duration: dur, ease: EASE_SNAP }, 0);
                }

                tl.fromTo(
                    collapsedEl,
                    { autoAlpha: 0, scale: reduced ? 1 : 0.96 },
                    {
                        autoAlpha: 1,
                        scale: 1,
                        duration: motionDuration(0.16),
                        ease: ISLAND_MOTION.layerBodyIn.ease,
                    },
                    reduced ? 0 : 0.055,
                );
            } else {
                const dur = motionDuration(ISLAND_MOTION.shellResize.duration);
                tl.set(collapsedEl, { autoAlpha: expanded ? 0 : 1, scale: 1 }, 0)
                    .set(expandedEl, { autoAlpha: expanded ? 1 : 0, scale: 1 }, 0)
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
                if (expanded && allLayers.length > 0) {
                    tl.set(allLayers, { autoAlpha: 1, x: 0, y: 0, scale: 1 }, 0);
                }
            }

            syncShape();
            morphTlRef.current = tl;
        },
        {
            scope: wrapperRef,
            dependencies: [
                expanded,
                width,
                height,
                targetRadius,
                pos.x,
                pos.y,
                shapeAnchor,
                isDragging,
                earStart,
                earEnd,
            ],
        },
    );

    const handleMouseEnter = () => {
        if (isDragging) return;
        clearTimers();
        if (!expanded) {
            if (bodyRef.current && !prefersReducedMotion()) {
                gsap.to(bodyRef.current, {
                    scaleX: ISLAND_MOTION.hoverBreath.scale,
                    scaleY: ISLAND_MOTION.hoverBreath.scale,
                    duration: ISLAND_MOTION.hoverBreath.duration,
                    ease: ISLAND_MOTION.hoverBreath.ease,
                    overwrite: "auto",
                });
            }
            hoverTimerRef.current = window.setTimeout(() => {
                onExpand();
            }, HOVER_INTENT_MS);
        }
    };

    const handleMouseLeave = () => {
        if (isDragging) return;
        clearTimers();
        if (!expanded && bodyRef.current) {
            gsap.to(bodyRef.current, {
                scaleX: 1,
                scaleY: 1,
                duration: motionDuration(0.15),
                ease: ISLAND_MOTION.hoverBreath.ease,
                overwrite: "auto",
            });
        }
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
            void invoke("pill_set_dragging", { dragging: true }).catch(() => {});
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
            void invoke("pill_set_dragging", { dragging: false }).catch(() => {});

            if (!cancelled) {
                const nearest = findNearestAnchor(e.clientX, e.clientY, viewport.w, viewport.h);
                if (nearest !== anchor) {
                    onAnchorChange(nearest);
                }
                if (expanded) {
                    onCollapse();
                }
            }

            if (bodyRef.current && !prefersReducedMotion()) {
                gsap.timeline({ defaults: { overwrite: "auto" } })
                    .to(bodyRef.current, {
                        scaleX: ISLAND_MOTION.landingSquash.scale,
                        scaleY: ISLAND_MOTION.landingSquash.scale,
                        duration: ISLAND_MOTION.landingSquash.downDuration,
                        ease: EASE_SNAP,
                    })
                    .to(bodyRef.current, {
                        scaleX: 1,
                        scaleY: 1,
                        duration: ISLAND_MOTION.landingSquash.upDuration,
                        ease: EASE_MORPH,
                    });
            } else if (bodyRef.current) {
                gsap.set(bodyRef.current, { scaleX: 1, scaleY: 1 });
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
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={(e) => finishDrag(e, false)}
                onPointerCancel={(e) => finishDrag(e, true)}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
                onClick={handleClick}
                className="notch-surface liquid-glass-morph relative overflow-hidden"
                style={{
                    width: targetMetrics.boxW,
                    height: targetMetrics.boxH,
                    transformOrigin: getTransformOrigin(shapeAnchor),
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
                            className="absolute inset-0 z-10 p-4"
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
                    <path
                        ref={rimPathRef}
                        d={targetMetrics.pathD}
                        fill="none"
                        stroke={highlightBorder ? "var(--rim-top)" : "var(--rim-base)"}
                        strokeWidth={1.25}
                        style={{ transition: "stroke var(--dur-fast) var(--ease-snap)" }}
                    />
                </svg>
            </div>
        </div>
    );
}
