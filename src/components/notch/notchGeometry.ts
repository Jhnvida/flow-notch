import type { AnchorPosition } from "../../types";

export const EAR_SIZE = 11;

export const ALL_ANCHORS: readonly AnchorPosition[] = [
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
];

export interface NotchBoxMetrics {
    boxW: number;
    boxH: number;
    padLeft: number;
    padTop: number;
    pathD: string;
}

export function buildNotchMetrics(
    anchor: AnchorPosition,
    w: number,
    h: number,
    r: number,
    dragging: boolean,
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

    switch (anchor) {
        case "top-center": {
            const boxW = w + e * 2;
            const pathD = `M 0 0 A ${e} ${e} 0 0 1 ${e} ${e} L ${e} ${h - cr} A ${cr} ${cr} 0 0 0 ${e + cr} ${h} L ${e + w - cr} ${h} A ${cr} ${cr} 0 0 0 ${e + w} ${h - cr} L ${e + w} ${e} A ${e} ${e} 0 0 1 ${boxW} 0 Z`;
            return { boxW, boxH: h, padLeft: e, padTop: 0, pathD };
        }
        case "bottom-center": {
            const boxW = w + e * 2;
            const pathD = `M 0 ${h} A ${e} ${e} 0 0 0 ${e} ${h - e} L ${e} ${cr} A ${cr} ${cr} 0 0 1 ${e + cr} 0 L ${e + w - cr} 0 A ${cr} ${cr} 0 0 1 ${e + w} ${cr} L ${e + w} ${h - e} A ${e} ${e} 0 0 0 ${boxW} ${h} Z`;
            return { boxW, boxH: h, padLeft: e, padTop: 0, pathD };
        }
        case "center-left": {
            const boxH = h + e * 2;
            const pathD = `M 0 0 A ${e} ${e} 0 0 0 ${e} ${e} L ${w - cr} ${e} A ${cr} ${cr} 0 0 1 ${w} ${e + cr} L ${w} ${e + h - cr} A ${cr} ${cr} 0 0 1 ${w - cr} ${e + h} L ${e} ${e + h} A ${e} ${e} 0 0 0 0 ${boxH} Z`;
            return { boxW: w, boxH, padLeft: 0, padTop: e, pathD };
        }
        case "center-right": {
            const boxH = h + e * 2;
            const pathD = `M ${w} 0 A ${e} ${e} 0 0 1 ${w - e} ${e} L ${cr} ${e} A ${cr} ${cr} 0 0 0 0 ${e + cr} L 0 ${e + h - cr} A ${cr} ${cr} 0 0 0 ${cr} ${e + h} L ${w - e} ${e + h} A ${e} ${e} 0 0 1 ${w} ${boxH} Z`;
            return { boxW: w, boxH, padLeft: 0, padTop: e, pathD };
        }
        case "top-left": {
            const boxW = w + e;
            const boxH = h + e;
            const pathD = `M 0 0 L ${boxW} 0 A ${e} ${e} 0 0 0 ${w} ${e} L ${w} ${h - cr} A ${cr} ${cr} 0 0 1 ${w - cr} ${h} L ${e} ${h} A ${e} ${e} 0 0 0 0 ${boxH} Z`;
            return { boxW, boxH, padLeft: 0, padTop: 0, pathD };
        }
        case "top-right": {
            const boxW = w + e;
            const boxH = h + e;
            const pathD = `M 0 0 L ${boxW} 0 L ${boxW} ${boxH} A ${e} ${e} 0 0 0 ${boxW - e} ${h} L ${e + cr} ${h} A ${cr} ${cr} 0 0 1 ${e} ${h - cr} L ${e} ${e} A ${e} ${e} 0 0 0 0 0 Z`;
            return { boxW, boxH, padLeft: e, padTop: 0, pathD };
        }
        case "bottom-left": {
            const boxW = w + e;
            const boxH = h + e;
            const pathD = `M 0 0 A ${e} ${e} 0 0 0 ${e} ${e} L ${w - cr} ${e} A ${cr} ${cr} 0 0 1 ${w} ${e + cr} L ${w} ${h} A ${e} ${e} 0 0 0 ${boxW} ${boxH} L 0 ${boxH} Z`;
            return { boxW, boxH, padLeft: 0, padTop: e, pathD };
        }
        case "bottom-right": {
            const boxW = w + e;
            const boxH = h + e;
            const pathD = `M ${boxW} 0 A ${e} ${e} 0 0 1 ${boxW - e} ${e} L ${e + cr} ${e} A ${cr} ${cr} 0 0 0 ${e} ${e + cr} L ${e} ${h} A ${e} ${e} 0 0 1 0 ${boxH} L ${boxW} ${boxH} Z`;
            return { boxW, boxH, padLeft: e, padTop: e, pathD };
        }
    }
}

export function computeBoxPosition(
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

export function findNearestAnchor(
    clientX: number,
    clientY: number,
    viewportW: number,
    viewportH: number,
): AnchorPosition {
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

export function getTransformOrigin(anchor: AnchorPosition): string {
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
