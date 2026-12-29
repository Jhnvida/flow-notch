import type { HTMLAttributes, ReactNode, Ref } from "react";

export interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
    dashed?: boolean;
    children?: ReactNode;
    ref?: Ref<HTMLDivElement>;
}

export function SurfaceCard({ dashed = false, className = "", style, children, ref, ...rest }: SurfaceCardProps) {
    return (
        <div
            ref={ref}
            className={`glass-card rounded-[10px] ${className}`}
            style={{
                background: "var(--surface-card)",
                border: dashed ? "1px dashed var(--border-strong)" : "1px solid var(--border-subtle)",
                ...style,
            }}
            {...rest}
        >
            {children}
        </div>
    );
}
