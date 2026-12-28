import { useMediaStore } from "../../../stores/useMediaStore";
import type { AnchorPosition } from "../../../types";
import { CrossfadeImage } from "../../ui/CrossfadeImage";
import { CompactProgressBar } from "./CompactProgressBar";

interface CompactMediaProps {
    vertical?: boolean;
    anchor: AnchorPosition;
}

export function buildWaveformBars(levels: [number, number, number, number]): number[] {
    const [a, b, c, d] = levels;
    return [a * 0.85, (a + b) * 0.55, b, (b + c) * 0.55, c, (c + d) * 0.5];
}

export function MediaWaveform({
    levels,
    isPlaying,
    vertical = false,
}: {
    levels: [number, number, number, number];
    isPlaying: boolean;
    vertical?: boolean;
}) {
    const bars = buildWaveformBars(levels);

    if (vertical) {
        return (
            <div aria-hidden="true" className="flex w-4 shrink-0 flex-col items-center gap-[2.5px]">
                {bars.map((level, idx) => {
                    const scaleX = isPlaying ? Math.max(0.2, Math.min(1, level)) : 0.2;
                    return (
                        <span
                            key={idx}
                            className="block h-[2px] w-full rounded-full transition-[transform,opacity]"
                            style={{
                                background: "var(--ink-primary)",
                                opacity: isPlaying ? 0.9 : 0.28,
                                transformOrigin: "center center",
                                transform: `scaleX(${scaleX.toFixed(3)})`,
                                transitionDuration: "var(--dur-micro)",
                                transitionTimingFunction: "var(--ease-snap)",
                                willChange: "transform, opacity",
                            }}
                        />
                    );
                })}
            </div>
        );
    }

    return (
        <div aria-hidden="true" className="flex h-4 shrink-0 items-center gap-[2.5px]">
            {bars.map((level, idx) => {
                const scaleY = isPlaying ? Math.max(0.2, Math.min(1, level)) : 0.2;
                return (
                    <span
                        key={idx}
                        className="block h-full w-[2px] rounded-full transition-[transform,opacity]"
                        style={{
                            background: "var(--ink-primary)",
                            opacity: isPlaying ? 0.9 : 0.28,
                            transformOrigin: "center center",
                            transform: `scaleY(${scaleY.toFixed(3)})`,
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                            willChange: "transform, opacity",
                        }}
                    />
                );
            })}
        </div>
    );
}

export function CompactMedia({ vertical = false, anchor }: CompactMediaProps) {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const audioLevels = useMediaStore((s) => s.audioLevels);

    const cover = thumbnail ? (
        <CrossfadeImage
            src={thumbnail}
            className="h-5 w-5 shrink-0 rounded-[6px]"
            style={{ border: "1px solid var(--rim-base)" }}
        />
    ) : null;

    if (vertical) {
        return (
            <div className="relative flex h-full w-full flex-col items-center justify-between gap-2.5 py-3">
                <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden">
                    {cover}
                    <span
                        className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                        style={{
                            color: "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
                        }}
                    >
                        {title}
                    </span>
                </div>
                <MediaWaveform levels={audioLevels} isPlaying={isPlaying} vertical />
                <CompactProgressBar vertical anchor={anchor} />
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full items-center justify-between gap-2.5 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {cover}
                <span
                    className="truncate text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>
            <MediaWaveform levels={audioLevels} isPlaying={isPlaying} />
            <CompactProgressBar anchor={anchor} />
        </div>
    );
}
