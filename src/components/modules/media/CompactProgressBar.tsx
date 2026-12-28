import { useMediaProgress } from "../../../hooks/useMediaProgress";
import type { AnchorPosition } from "../../../types";

interface CompactProgressBarProps {
    vertical?: boolean;
    anchor: AnchorPosition;
}

export function CompactProgressBar({ vertical = false, anchor }: CompactProgressBarProps) {
    const { progress, hasDuration, isPlaying } = useMediaProgress();

    if (!hasDuration) return null;

    if (vertical) {
        const edgeClass = anchor.endsWith("-right") ? "left-0" : "right-0";
        return (
            <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-4 ${edgeClass} w-[2px] overflow-hidden rounded-full transition-opacity`}
                style={{
                    background: "var(--rim-subtle)",
                    opacity: isPlaying ? 0.95 : 0.45,
                    transitionDuration: "var(--dur-base)",
                    transitionTimingFunction: "var(--ease-settle)",
                }}
            >
                <div
                    className="h-full w-full rounded-full transition-[transform,opacity]"
                    style={{
                        background: "var(--ink-primary)",
                        opacity: isPlaying ? 0.72 : 0.28,
                        transformOrigin: "top center",
                        transform: `scaleY(${progress.toFixed(4)})`,
                        transitionDuration: "300ms",
                        transitionTimingFunction: "var(--ease-settle)",
                        willChange: "transform, opacity",
                    }}
                />
            </div>
        );
    }

    return (
        <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 bottom-0 h-[2px] overflow-hidden rounded-full transition-opacity"
            style={{
                background: "var(--rim-subtle)",
                opacity: isPlaying ? 0.95 : 0.45,
                transitionDuration: "var(--dur-base)",
                transitionTimingFunction: "var(--ease-settle)",
            }}
        >
            <div
                className="h-full w-full rounded-full transition-[transform,opacity]"
                style={{
                    background: "var(--ink-primary)",
                    opacity: isPlaying ? 0.72 : 0.28,
                    transformOrigin: "left center",
                    transform: `scaleX(${progress.toFixed(4)})`,
                    transitionDuration: "300ms",
                    transitionTimingFunction: "var(--ease-settle)",
                    willChange: "transform, opacity",
                }}
            />
        </div>
    );
}
