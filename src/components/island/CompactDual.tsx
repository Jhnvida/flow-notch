import { formatTimeMs, useFocusStore } from "../../stores/useFocusStore";
import { useMediaStore } from "../../stores/useMediaStore";
import type { AnchorPosition } from "../../types";
import { CircularProgress } from "../modules/focus/CircularProgress";
import { CompactProgressBar } from "../modules/media/CompactProgressBar";
import { CrossfadeImage } from "../ui/CrossfadeImage";

interface CompactDualProps {
    vertical?: boolean;
    anchor: AnchorPosition;
}

export function CompactDual({ vertical = false, anchor }: CompactDualProps) {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const audioLevels = useMediaStore((s) => s.audioLevels);

    const focusStatus = useFocusStore((s) => s.status);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);

    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    if (vertical) {
        return (
            <div className="relative flex h-full w-full flex-col items-center justify-between gap-2.5 py-3">
                <div className="flex min-h-0 flex-1 flex-col items-center gap-2 overflow-hidden">
                    {thumbnail && (
                        <CrossfadeImage
                            src={thumbnail}
                            className="h-5 w-5 shrink-0 rounded-[5px]"
                            style={{ border: "1px solid var(--rim-base)" }}
                        />
                    )}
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

                <span aria-hidden="true" className="h-px w-3.5 shrink-0" style={{ background: "var(--rim-base)" }} />

                <div className="flex shrink-0 flex-col items-center gap-2">
                    <CircularProgress
                        progress={remainingProgress}
                        size={16}
                        strokeWidth={2}
                        muted={focusStatus === "paused"}
                    />

                    <span
                        className="tabular-nums text-[12px] leading-[1.2] font-medium tracking-[-0.02em]"
                        style={{
                            color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
                        }}
                    >
                        {formatTimeMs(remainingMs)}
                    </span>

                    <div aria-hidden="true" className="flex w-[13px] shrink-0 flex-col items-center gap-0.5">
                        {audioLevels.slice(0, 3).map((level, idx) => {
                            const scaleX = isPlaying ? Math.max(0.2, Math.min(1, level)) : 0.2;
                            return (
                                <span
                                    key={idx}
                                    className="block h-0.5 w-full rounded-full transition-[transform,opacity]"
                                    style={{
                                        background: "var(--ink-primary)",
                                        opacity: isPlaying ? 0.85 : 0.28,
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
                </div>

                <CompactProgressBar vertical anchor={anchor} />
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full items-center justify-between gap-2.5 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {thumbnail && (
                    <CrossfadeImage
                        src={thumbnail}
                        className="h-5 w-5 shrink-0 rounded-[5px]"
                        style={{ border: "1px solid var(--rim-base)" }}
                    />
                )}
                <span
                    className="truncate text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>

            <span aria-hidden="true" className="h-3.5 w-px shrink-0" style={{ background: "var(--rim-base)" }} />

            <div className="flex shrink-0 items-center gap-2">
                <CircularProgress
                    progress={remainingProgress}
                    size={16}
                    strokeWidth={2}
                    muted={focusStatus === "paused"}
                />

                <span
                    className="tabular-nums text-[12px] leading-[1.2] font-medium tracking-[-0.02em]"
                    style={{
                        color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                    }}
                >
                    {formatTimeMs(remainingMs)}
                </span>

                <div aria-hidden="true" className="flex h-[13px] shrink-0 items-center gap-0.5">
                    {audioLevels.slice(0, 3).map((level, idx) => {
                        const scaleY = isPlaying ? Math.max(0.2, Math.min(1, level)) : 0.2;
                        return (
                            <span
                                key={idx}
                                className="block h-full w-0.5 rounded-full transition-[transform,opacity]"
                                style={{
                                    background: "var(--ink-primary)",
                                    opacity: isPlaying ? 0.85 : 0.28,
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
            </div>

            <CompactProgressBar anchor={anchor} />
        </div>
    );
}
