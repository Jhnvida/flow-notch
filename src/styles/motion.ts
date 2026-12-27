import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import type { AnchorPosition } from "../types";

gsap.registerPlugin(useGSAP, CustomEase);

export const EASE_SNAP = CustomEase.create("flowSnap", "M0,0 C0.2,0.9 0.25,1 1,1");
export const EASE_MORPH = CustomEase.create("flowMorph", "M0,0 C0.18,1.02 0.26,1 1,1");
export const EASE_SETTLE = CustomEase.create("flowSettle", "M0,0 C0.12,0.96 0.22,1 1,1");
export const EASE_EXIT = CustomEase.create("flowExit", "M0,0 C0.4,0 0.9,0.5 1,1");

export const FLOW_EASE = EASE_SETTLE;
export const FLOW_EXIT_EASE = EASE_EXIT;

export function prefersReducedMotion(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motionDuration(seconds: number): number {
    return prefersReducedMotion() ? Math.min(seconds, 0.09) : seconds;
}

export function getAnchorOffset(anchor: AnchorPosition): { x: number; y: number } {
    switch (anchor) {
        case "top-left":
            return { x: -5, y: -5 };
        case "top-right":
            return { x: 5, y: -5 };
        case "bottom-left":
            return { x: -5, y: 5 };
        case "bottom-right":
            return { x: 5, y: 5 };
        case "bottom-center":
            return { x: 0, y: 6 };
        case "center-left":
            return { x: -7, y: 0 };
        case "center-right":
            return { x: 7, y: 0 };
        default:
            return { x: 0, y: -6 };
    }
}

export function getMorphSquash(anchor: AnchorPosition, expanding: boolean): { scaleX: number; scaleY: number } {
    const isHorizontalEdge = anchor === "top-center" || anchor === "bottom-center";
    if (expanding) {
        return isHorizontalEdge ? { scaleX: 1.014, scaleY: 0.988 } : { scaleX: 0.99, scaleY: 1.014 };
    }
    return isHorizontalEdge ? { scaleX: 0.986, scaleY: 1.012 } : { scaleX: 1.012, scaleY: 0.986 };
}

export const ISLAND_MOTION = {
    shellExpand: {
        duration: 0.27,
        ease: EASE_MORPH,
    },
    shellCollapse: {
        duration: 0.21,
        ease: EASE_MORPH,
    },
    shellResize: {
        duration: 0.22,
        ease: EASE_MORPH,
    },
    layerHeaderIn: {
        duration: 0.18,
        at: 0.04,
        ease: EASE_SETTLE,
    },
    layerBodyIn: {
        duration: 0.22,
        at: 0.08,
        ease: EASE_SETTLE,
    },
    layerFooterIn: {
        duration: 0.21,
        at: 0.105,
        ease: EASE_SETTLE,
    },
    layersOut: {
        duration: 0.085,
        ease: EASE_EXIT,
    },
    tabIndicator: {
        duration: 0.19,
        ease: EASE_MORPH,
    },
    tabContent: {
        duration: 0.18,
        stagger: 0.022,
        ease: EASE_SETTLE,
    },
    hoverBreath: {
        scale: 1.035,
        duration: 0.14,
        ease: EASE_SNAP,
    },
    specularFollow: {
        duration: 0.12,
        ease: "power2.out",
    },
    microPop: {
        duration: 0.14,
        ease: EASE_SNAP,
    },
    eventPulse: {
        duration: 0.24,
        ease: EASE_MORPH,
    },
} as const;
