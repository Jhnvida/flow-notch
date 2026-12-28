import type { CSSProperties, ReactNode } from "react";

interface CircularProgressProps {
    progress: number;
    size: number;
    strokeWidth?: number;
    muted?: boolean;
    showKnob?: boolean;
    children?: ReactNode;
}

export function CircularProgress({
    progress,
    size,
    strokeWidth = 2.5,
    muted = false,
    showKnob = false,
    children,
}: CircularProgressProps) {
    const clamped = Math.min(1, Math.max(0, progress));
    const degrees = clamped * 360;
    const ringMask = `radial-gradient(farthest-side, transparent calc(100% - ${strokeWidth}px), #000 calc(100% - ${strokeWidth - 0.6}px))`;

    const knobVisible = showKnob && !muted && clamped > 0.01 && clamped < 0.995;
    const radius = size / 2 - strokeWidth / 2;
    const angleRad = ((degrees - 90) * Math.PI) / 180;
    const knobX = size / 2 + radius * Math.cos(angleRad);
    const knobY = size / 2 + radius * Math.sin(angleRad);

    return (
        <div
            className="relative flex shrink-0 items-center justify-center rounded-full"
            style={{ width: size, height: size }}
            aria-hidden="true"
        >
            <div
                className="absolute inset-0 rounded-full"
                style={{
                    background: "var(--surface-control)",
                    WebkitMask: ringMask,
                    mask: ringMask,
                }}
            />

            <div
                className="circular-ring-fill absolute inset-0 rounded-full"
                style={
                    {
                        "--ring-deg": `${degrees.toFixed(2)}deg`,
                        opacity: muted ? 0.35 : 0.94,
                        WebkitMask: ringMask,
                        mask: ringMask,
                    } as CSSProperties
                }
            />

            {knobVisible && (
                <span
                    className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                        left: `${knobX.toFixed(2)}px`,
                        top: `${knobY.toFixed(2)}px`,
                        background: "var(--ink-primary)",
                    }}
                />
            )}

            {children && <div className="relative z-10 flex items-center justify-center">{children}</div>}
        </div>
    );
}
