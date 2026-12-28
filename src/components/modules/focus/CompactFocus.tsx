import { formatTimeMs, useFocusStore } from "../../../stores/useFocusStore";
import { CircularProgress } from "./CircularProgress";

export function CompactFocus({ vertical = false }: { vertical?: boolean }) {
    const status = useFocusStore((s) => s.status);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);

    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-between py-3.5">
                <CircularProgress
                    progress={remainingProgress}
                    size={18}
                    strokeWidth={2}
                    muted={status === "paused"}
                />

                <span
                    className="tabular-nums text-[13px] leading-[1.2] font-medium tracking-[-0.02em]"
                    style={{
                        color: status === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {formatTimeMs(remainingMs)}
                </span>
            </div>
        );
    }

    return (
        <div className="flex h-full w-full items-center justify-between px-3.5">
            <CircularProgress
                    progress={remainingProgress}
                    size={18}
                    strokeWidth={2}
                    muted={status === "paused"}
                />

            <span
                className="tabular-nums text-[13px] leading-[1.2] font-medium tracking-[-0.02em]"
                style={{
                    color: status === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                }}
            >
                {formatTimeMs(remainingMs)}
            </span>
        </div>
    );
}
