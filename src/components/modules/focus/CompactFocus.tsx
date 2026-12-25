import { formatTimeMs, useFocusStore } from "../../../stores/useFocusStore";
import { CircularProgress } from "./CircularProgress";

export function CompactFocus() {
    const status = useFocusStore((s) => s.status);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);

    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    return (
        <div className="flex h-full w-full items-center justify-between px-3.5">
            <CircularProgress progress={remainingProgress} size={18} strokeWidth={2} muted={status === "paused"} />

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
