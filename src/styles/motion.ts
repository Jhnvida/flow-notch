import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import type { AnchorPosition } from "../types";

gsap.registerPlugin(useGSAP, CustomEase);

export const FLOW_EASE = CustomEase.create("flowEase", "M0,0 C0.16,1 0.3,1 1,1");
export const FLOW_EXIT_EASE = CustomEase.create("flowExitEase", "M0,0 C0.4,0 0.85,0.45 1,1");

export function getAnchorOffset(anchor: AnchorPosition): { x: number; y: number } {
    switch (anchor) {
        case "bottom-left":
        case "bottom-center":
        case "bottom-right":
            return { x: 0, y: -6 };
        case "center-left":
            return { x: 6, y: 0 };
        case "center-right":
            return { x: -6, y: 0 };
        default:
            return { x: 0, y: 6 };
    }
}

export const ISLAND_MOTION = {
    shellExpand: {
        duration: 0.34,
        ease: FLOW_EASE,
    },
    shellCollapse: {
        duration: 0.26,
        ease: FLOW_EASE,
    },
    shellResize: {
        duration: 0.26,
        ease: FLOW_EASE,
    },
    layerHeaderIn: {
        duration: 0.2,
        at: 0.025,
        ease: FLOW_EASE,
    },
    layerBodyIn: {
        duration: 0.24,
        at: 0.055,
        ease: FLOW_EASE,
    },
    layerFooterIn: {
        duration: 0.22,
        at: 0.085,
        ease: FLOW_EASE,
    },
    layersOut: {
        duration: 0.1,
        ease: FLOW_EXIT_EASE,
    },
    tabIndicator: {
        duration: 0.24,
        ease: FLOW_EASE,
    },
    tabContent: {
        duration: 0.22,
        stagger: 0.028,
        ease: FLOW_EASE,
    },
    hoverBreath: {
        scale: 1.03,
        duration: 0.18,
        ease: FLOW_EASE,
    },
    specularFollow: {
        duration: 0.14,
        ease: "power2.out",
    },
} as const;
