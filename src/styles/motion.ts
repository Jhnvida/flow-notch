import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import type { AnchorPosition } from "../types";

gsap.registerPlugin(useGSAP, CustomEase);

export const EASE_SNAP = CustomEase.create("flowSnap", "M0,0 C0.2,0.9 0.25,1 1,1");
export const EASE_MORPH = CustomEase.create("flowMorph", "M0,0 C0.16,1.035 0.24,1 1,1");
export const EASE_SETTLE = CustomEase.create("flowSettle", "M0,0 C0.12,0.97 0.2,1 1,1");
export const EASE_EXIT = CustomEase.create("flowExit", "M0,0 C0.4,0 0.88,0.52 1,1");

export const CSS_EASE = {
    snap: "var(--ease-snap)",
    morph: "var(--ease-morph)",
    settle: "var(--ease-settle)",
    exit: "var(--ease-exit)",
} as const;

export const FLOW_EASE = EASE_SETTLE;
export const FLOW_EXIT_EASE = EASE_EXIT;

export function prefersReducedMotion(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motionDuration(seconds: number): number {
    return prefersReducedMotion() ? Math.min(seconds, 0.08) : seconds;
}

export function getAnchorOffset(anchor: AnchorPosition): { x: number; y: number } {
    switch (anchor) {
        case "top-left":
            return { x: -4, y: -4 };
        case "top-right":
            return { x: 4, y: -4 };
        case "bottom-left":
            return { x: -4, y: 4 };
        case "bottom-right":
            return { x: 4, y: 4 };
        case "bottom-center":
            return { x: 0, y: 5 };
        case "center-left":
            return { x: -6, y: 0 };
        case "center-right":
            return { x: 6, y: 0 };
        default:
            return { x: 0, y: -5 };
    }
}

export function getMorphSquash(anchor: AnchorPosition, expanding: boolean): { scaleX: number; scaleY: number } {
    const isHorizontalEdge =
        anchor === "top-center" ||
        anchor === "bottom-center" ||
        anchor === "top-left" ||
        anchor === "top-right" ||
        anchor === "bottom-left" ||
        anchor === "bottom-right";
    if (expanding) {
        return isHorizontalEdge ? { scaleX: 1.012, scaleY: 0.988 } : { scaleX: 0.99, scaleY: 1.012 };
    }
    return isHorizontalEdge ? { scaleX: 0.988, scaleY: 1.01 } : { scaleX: 1.01, scaleY: 0.988 };
}

export function animateSlidingIndicator(
    indicator: HTMLElement,
    targetX: number,
    targetWidth: number,
    autoAlpha = 1,
): gsap.core.Timeline {
    const dur = motionDuration(ISLAND_MOTION.tabIndicator.duration);
    const reduced = prefersReducedMotion();
    const tl = gsap.timeline({ defaults: { overwrite: "auto" } });

    tl.to(
        indicator,
        {
            x: targetX,
            width: targetWidth,
            autoAlpha,
            duration: dur,
            ease: ISLAND_MOTION.tabIndicator.ease,
        },
        0,
    );

    if (!reduced) {
        tl.to(
            indicator,
            {
                scaleX: 1.06,
                scaleY: 0.94,
                duration: dur * 0.38,
                ease: EASE_SNAP,
            },
            0,
        ).to(
            indicator,
            {
                scaleX: 1,
                scaleY: 1,
                duration: dur * 0.66,
                ease: ISLAND_MOTION.tabIndicator.ease,
            },
            dur * 0.34,
        );
    }

    return tl;
}

export const ISLAND_MOTION = {
    shellExpand: {
        duration: 0.28,
        ease: EASE_MORPH,
    },
    shellCollapse: {
        duration: 0.22,
        ease: EASE_MORPH,
    },
    shellResize: {
        duration: 0.24,
        ease: EASE_MORPH,
    },
    layerHeaderIn: {
        duration: 0.17,
        at: 0.035,
        ease: EASE_SETTLE,
    },
    layerBodyIn: {
        duration: 0.21,
        at: 0.065,
        ease: EASE_SETTLE,
    },
    layerFooterIn: {
        duration: 0.2,
        at: 0.09,
        ease: EASE_SETTLE,
    },
    layersOut: {
        duration: 0.08,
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
        scale: 1.028,
        duration: 0.13,
        ease: EASE_SNAP,
    },
    dragLift: {
        scale: 1.022,
        duration: 0.13,
        ease: EASE_SNAP,
    },
    landingSquash: {
        scale: 0.986,
        downDuration: 0.06,
        upDuration: 0.16,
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
        duration: 0.22,
        ease: EASE_MORPH,
    },
} as const;
