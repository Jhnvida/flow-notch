import { useMediaStore } from "../../../stores/useMediaStore";

export function CompactMedia() {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const audioLevels = useMediaStore((s) => s.audioLevels);

    return (
        <div className="flex h-full w-full items-center justify-between gap-2.5 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {thumbnail && (
                    <img
                        src={thumbnail}
                        alt=""
                        className="h-5 w-5 shrink-0 rounded-[5px] object-cover"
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

            <div aria-hidden="true" className="flex h-4 shrink-0 items-center gap-[2.5px]">
                {audioLevels.map((level, idx) => {
                    const scaleY = isPlaying ? Math.max(0.18, Math.min(1, level)) : 0.18;
                    return (
                        <span
                            key={idx}
                            className="block h-full w-0.5 rounded-full transition-transform duration-75 ease-out"
                            style={{
                                background: "var(--ink-primary)",
                                opacity: isPlaying ? 0.88 : 0.32,
                                transformOrigin: "center center",
                                transform: `scaleY(${scaleY.toFixed(3)})`,
                                willChange: "transform",
                            }}
                        />
                    );
                })}
            </div>
        </div>
    );
}
