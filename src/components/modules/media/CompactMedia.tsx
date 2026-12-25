import { useMediaStore } from "../../../stores/useMediaStore";

const BAR_DELAYS = ["0ms", "180ms", "90ms", "260ms"];

export function CompactMedia() {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);

    return (
        <div className="flex h-full w-full items-center justify-between gap-2.5 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {thumbnail && (
                    <img
                        src={thumbnail}
                        alt=""
                        className="h-5.5 w-5.5 shrink-0 rounded-[6px] object-cover"
                        style={{ border: "1px solid var(--rim-base)" }}
                    />
                )}
                <span
                    className="truncate text-[12px] leading-none font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>

            <div aria-hidden="true" className="flex h-3.5 shrink-0 items-end gap-0.5">
                {BAR_DELAYS.map((delay, idx) => (
                    <span
                        key={idx}
                        className={
                            isPlaying
                                ? "sound-bar block h-full w-0.5 rounded-full"
                                : "block h-full w-0.5 rounded-full transition-transform duration-300"
                        }
                        style={{
                            background: "var(--ink-primary)",
                            opacity: isPlaying ? 0.85 : 0.35,
                            animationDelay: delay,
                            transform: isPlaying ? undefined : "scaleY(0.28)",
                            transformOrigin: "bottom center",
                        }}
                    />
                ))}
            </div>
        </div>
    );
}
