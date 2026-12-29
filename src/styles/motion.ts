import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import type { AnchorPosition } from "../types";

gsap.registerPlugin(useGSAP, CustomEase);

export const EASE_SPRING = CustomEase.create("flowSpring", "M0,0 C0.22,1.09 0.36,1.035 1,1");
export const EASE_FLUID = CustomEase.create("flowFluid", "M0,0 C0.22,1 0.36,1 1,1");
export const EASE_EXIT = CustomEase.create("flowExit", "M0,0 C0.32,0 0.67,0 1,1");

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
            return { x: -3, y: -3 };
        case "top-right":
            return { x: 3, y: -3 };
        case "bottom-left":
            return { x: -3, y: 3 };
        case "bottom-right":
            return { x: 3, y: 3 };
        case "bottom-center":
            return { x: 0, y: 4 };
        case "center-left":
            return { x: -4, y: 0 };
        case "center-right":
            return { x: 4, y: 0 };
        default:
            return { x: 0, y: -4 };
    }
}

export function animateSlidingIndicator(
    indicator: HTMLElement,
    targetX: number,
    targetWidth: number,
    autoAlpha = 1,
): gsap.core.Tween {
    return gsap.to(indicator, {
        x: targetX,
        width: targetWidth,
        autoAlpha,
        duration: motionDuration(ISLAND_MOTION.tabIndicator.duration),
        ease: ISLAND_MOTION.tabIndicator.ease,
        overwrite: "auto",
    });
}

export const ISLAND_MOTION = {
    shellExpand: {
        duration: 0.38,
        ease: EASE_SPRING,
    },
    shellCollapse: {
        duration: 0.32,
        ease: EASE_SPRING,
    },
    shellResize: {
        duration: 0.3,
        ease: EASE_SPRING,
    },
    layerIn: {
        duration: 0.22,
        at: 0.06,
        ease: EASE_FLUID,
    },
    layersOut: {
        duration: 0.11,
        ease: EASE_EXIT,
    },
    tabIndicator: {
        duration: 0.24,
        ease: EASE_FLUID,
    },
    tabContent: {
        duration: 0.2,
        ease: EASE_FLUID,
    },
    menuIn: {
        duration: 0.15,
        ease: EASE_FLUID,
    },
    microState: {
        duration: 0.14,
        ease: EASE_FLUID,
    },
    dragLift: {
        scale: 1.015,
        duration: 0.16,
        ease: EASE_FLUID,
    },
    landingSettle: {
        duration: 0.22,
        ease: EASE_FLUID,
    },
} as const;
