export type StatusTone = "active" | "muted" | "destructive";

export interface StatusBadgeProps {
    label: string;
    tone?: StatusTone;
    dot?: boolean;
    className?: string;
}

export function StatusBadge({ label, tone = "muted", dot = false, className = "" }: StatusBadgeProps) {
    const color =
        tone === "destructive"
            ? "var(--accent-destructive)"
            : tone === "active"
              ? "var(--ink-primary)"
              : "var(--ink-tertiary)";

    const bg =
        tone === "destructive"
            ? "var(--accent-destructive-soft)"
            : tone === "active"
              ? "var(--surface-control)"
              : "transparent";

    return (
        <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full text-[11px] leading-none font-medium ${
                bg !== "transparent" ? "px-2 py-1" : ""
            } ${className}`}
            style={{ color, background: bg }}
        >
            {dot && (
                <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                        background: color,
                        opacity: tone === "active" ? 0.9 : 0.55,
                    }}
                />
            )}
            {label}
        </span>
    );
}
