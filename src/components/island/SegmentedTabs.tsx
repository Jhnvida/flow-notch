import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
import { ISLAND_MOTION } from "../../styles/motion";
import type { IslandTab } from "../../types";

const TABS: { id: IslandTab; label: string }[] = [
    { id: "media", label: "Mídia" },
    { id: "shelf", label: "Shelf" },
    { id: "focus", label: "Foco" },
];

interface SegmentedTabsProps {
    activeTab: IslandTab;
    onSelect: (tab: IslandTab) => void;
}

export function SegmentedTabs({ activeTab, onSelect }: SegmentedTabsProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLSpanElement>(null);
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
                    autoAlpha: 1,
                });
                hasInitializedRef.current = true;
                return;
            }

            gsap.to(indicator, {
                x: targetX,
                width: targetWidth,
                autoAlpha: 1,
                duration: ISLAND_MOTION.tabIndicator.duration,
                ease: ISLAND_MOTION.tabIndicator.ease,
                overwrite: "auto",
            });
        },
        { scope: containerRef, dependencies: [activeTab] },
    );

    useGSAP(
        () => () => {
            hasInitializedRef.current = false;
        },
        { scope: containerRef },
    );

    return (
        <div
            ref={containerRef}
            role="tablist"
            aria-label="Módulos do FlowNotch"
            className="relative inline-flex h-[30px] items-center rounded-full p-[3px]"
            style={{
                background: "var(--surface-subtle)",
                border: "1px solid var(--rim-base)",
            }}
        >
            <span
                ref={indicatorRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-[3px] bottom-[3px] left-0 rounded-full"
                style={{
                    background: "var(--surface-elevated)",
                    boxShadow: "inset 0 1px 0 0 rgba(255, 255, 255, 0.14)",
                    willChange: "transform, width",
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
                        className="relative z-10 flex h-[22px] cursor-pointer items-center justify-center rounded-full px-3.5 text-[12px] leading-none font-medium transition-[color,transform] duration-150 outline-none active:scale-[0.97]"
                        style={{
                            color: isActive ? "var(--ink-primary)" : "var(--ink-secondary)",
                        }}
                    >
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}
