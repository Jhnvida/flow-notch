import type { CSSProperties, ReactNode } from "react";

interface CircularProgressProps {
    progress: number;
    size: number;
    strokeWidth?: number;
    muted?: boolean;
    children?: ReactNode;
}

export function CircularProgress({
    progress,
    size,
    strokeWidth = 2.5,
    muted = false,
    children,
}: CircularProgressProps) {
    const clamped = Math.min(1, Math.max(0, progress));
    const degrees = clamped * 360;
    const ringMask = `radial-gradient(farthest-side, transparent calc(100% - ${strokeWidth}px), #000 calc(100% - ${strokeWidth - 0.6}px))`;

    return (
        <div
            className="relative flex shrink-0 items-center justify-center rounded-full"
            style={{ width: size, height: size }}
            aria-hidden="true"
        >
            <div
                className="absolute inset-0 rounded-full"
                style={{
                    background: "var(--surface-elevated)",
                    WebkitMask: ringMask,
                    mask: ringMask,
                }}
            />

            <div
                className="circular-ring-fill absolute inset-0 rounded-full"
                style={
                    {
                        "--ring-deg": `${degrees.toFixed(2)}deg`,
                        opacity: muted ? 0.35 : 0.92,
                        WebkitMask: ringMask,
                        mask: ringMask,
                    } as CSSProperties
                }
            />

            {children && <div className="relative z-10 flex items-center justify-center">{children}</div>}
        </div>
    );
}
