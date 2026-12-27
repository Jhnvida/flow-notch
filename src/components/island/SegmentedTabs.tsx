import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { EASE_SNAP, ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../styles/motion";
import type { IslandTab } from "../../types";

const TABS: { id: IslandTab; label: string }[] = [
    { id: "media", label: "Mídia" },
    { id: "shelf", label: "Arquivos" },
    { id: "focus", label: "Foco" },
];

interface SegmentedTabsProps {
    activeTab: IslandTab;
    onSelect: (tab: IslandTab) => void;
    dimmed?: boolean;
}

export function SegmentedTabs({ activeTab, onSelect, dimmed = false }: SegmentedTabsProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLSpanElement>(null);
    const indicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const buttonRefs = useRef<Record<IslandTab, HTMLButtonElement | null>>({
        media: null,
        shelf: null,
        focus: null,
    });
    const hasInitializedRef = useRef(false);

    useGSAP(
        () => {
            const indicator = indicatorRef.current;
            const activeButton = buttonRefs.current[activeTab];
            if (!indicator || !activeButton) return;

            const targetX = activeButton.offsetLeft;
            const targetWidth = activeButton.offsetWidth;

            if (!hasInitializedRef.current) {
                gsap.set(indicator, {
                    x: targetX,
                    width: targetWidth,
                    scaleX: 1,
                    scaleY: 1,
                    autoAlpha: dimmed ? 0.25 : 1,
                });
                hasInitializedRef.current = true;
                return;
            }

            indicatorTlRef.current?.kill();

            const dur = motionDuration(ISLAND_MOTION.tabIndicator.duration);
            const reduced = prefersReducedMotion();
            const tl = gsap.timeline({ defaults: { overwrite: "auto" } });

            tl.to(
                indicator,
                {
                    x: targetX,
                    width: targetWidth,
                    autoAlpha: dimmed ? 0.25 : 1,
                    duration: dur,
                    ease: ISLAND_MOTION.tabIndicator.ease,
                },
                0,
            );

            if (!reduced) {
                tl.to(
                    indicator,
                    {
                        scaleX: 1.07,
                        scaleY: 0.94,
                        duration: dur * 0.4,
                        ease: EASE_SNAP,
                    },
                    0,
                ).to(
                    indicator,
                    {
                        scaleX: 1,
                        scaleY: 1,
                        duration: dur * 0.65,
                        ease: ISLAND_MOTION.tabIndicator.ease,
                    },
                    dur * 0.35,
                );
            }

            indicatorTlRef.current = tl;
        },
        { scope: containerRef, dependencies: [activeTab, dimmed] },
    );

    useGSAP(
        () => () => {
            indicatorTlRef.current?.kill();
            hasInitializedRef.current = false;
        },
        { scope: containerRef },
    );

    return (
        <div
            ref={containerRef}
            role="tablist"
            aria-label="Módulos do FlowNotch"
            className="relative inline-flex h-7.5 items-center rounded-full p-0.5"
            style={{
                background: "var(--surface-subtle)",
                border: "1px solid var(--rim-base)",
            }}
        >
            <span
                ref={indicatorRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full"
                style={{
                    background: "var(--surface-elevated)",
                    boxShadow: "inset 0 1px 0 0 rgba(255, 255, 255, 0.14)",
                    willChange: "transform, width, opacity",
                }}
            />

            {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                    <button
                        key={tab.id}
                        ref={(el) => {
                            buttonRefs.current[tab.id] = el;
                        }}
                        role="tab"
                        type="button"
                        aria-selected={isActive}
                        onClick={() => onSelect(tab.id)}
                        className="relative z-10 flex h-6.5 cursor-pointer items-center justify-center rounded-full px-3.5 text-[12px] leading-none font-medium transition-[color,transform] duration-120 outline-none active:scale-[0.95]"
                        style={{
                            color: isActive && !dimmed ? "var(--ink-primary)" : "var(--ink-secondary)",
                        }}
                    >
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}
