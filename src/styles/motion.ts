import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";

gsap.registerPlugin(useGSAP, CustomEase);

export const FLOW_EASE = CustomEase.create("flowEase", "M0,0 C0.19,1 0.22,1 1,1");

export const ISLAND_MOTION = {
    shellExpand: {
        duration: 0.38,
        ease: FLOW_EASE,
    },
    shellCollapse: {
        duration: 0.34,
        ease: FLOW_EASE,
    },
    shellResize: {
        duration: 0.3,
        ease: FLOW_EASE,
    },
    layerHeaderIn: {
        duration: 0.22,
        at: 0.03,
        ease: FLOW_EASE,
    },
    layerBodyIn: {
        duration: 0.28,
        at: 0.07,
        ease: FLOW_EASE,
    },
    layerFooterIn: {
        duration: 0.26,
        at: 0.11,
        ease: FLOW_EASE,
    },
    layersOut: {
        duration: 0.11,
        ease: "power2.in",
    },
    tabIndicator: {
        duration: 0.32,
        ease: FLOW_EASE,
    },
    tabContent: {
        duration: 0.26,
        stagger: 0.035,
        ease: FLOW_EASE,
    },
    hoverBreath: {
        scale: 1.04,
        duration: 0.22,
        ease: FLOW_EASE,
    },
    specularFollow: {
        duration: 0.16,
        ease: "power2.out",
    },
} as const;
