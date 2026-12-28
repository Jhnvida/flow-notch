import type { ReactNode } from "react";

export interface EmptyStateProps {
    icon?: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
    dashed?: boolean;
    className?: string;
}

export function EmptyState({ icon, title, description, action, dashed = false, className = "" }: EmptyStateProps) {
    return (
        <div
            className={`flex h-full w-full flex-col items-center justify-center gap-2 text-center ${
                dashed ? "rounded-[10px] px-4 py-3" : "px-3 py-2"
            } ${className}`}
            style={
                dashed
                    ? {
                          background: "var(--surface-card)",
                          border: "1px dashed var(--border-strong)",
                      }
                    : undefined
            }
        >
            {icon && (
                <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    style={{
                        background: "var(--surface-control)",
                        color: "var(--ink-secondary)",
                    }}
                >
                    {icon}
                </span>
            )}
            <div className="min-w-0 max-w-full">
                <p
                    className="font-display truncate text-[14px] leading-snug font-semibold tracking-[-0.015em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </p>
                {description && (
                    <p className="mt-0.5 truncate text-[12px] leading-snug" style={{ color: "var(--ink-tertiary)" }}>
                        {description}
                    </p>
                )}
            </div>
            {action && <div className="mt-1 shrink-0">{action}</div>}
        </div>
    );
}
