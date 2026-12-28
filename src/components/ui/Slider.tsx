import { useRef, useState } from "react";

export interface SliderProps {
    value: number;
    min: number;
    max: number;
    step?: number;
    disabled?: boolean;
    ariaLabel: string;
    ariaValueText?: string;
    variant?: "track" | "bar";
    displayLabel?: string;
    onChange: (value: number) => void;
    onCommit?: (value: number) => void;
    className?: string;
}

export function Slider({
    value,
    min,
    max,
    step = 1,
    disabled = false,
    ariaLabel,
    ariaValueText,
    variant = "track",
    displayLabel,
    onChange,
    onCommit,
    className = "",
}: SliderProps) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [dragging, setDragging] = useState(false);

    const span = max - min;
    const clamped = Math.min(max, Math.max(min, value));
    const ratio = span > 0 ? (clamped - min) / span : 0;
    const pct = ratio * 100;

    const computeFromClientX = (clientX: number): number => {
        const el = trackRef.current;
        if (!el || span <= 0) return clamped;
        const rect = el.getBoundingClientRect();
        const r = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        return min + r * span;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        onChange(computeFromClientX(e.clientX));
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging || disabled) return;
        onChange(computeFromClientX(e.clientX));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging) return;
        const finalVal = computeFromClientX(e.clientX);
        setDragging(false);
        onChange(finalVal);
        onCommit?.(finalVal);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (disabled) return;
        let next: number | null = null;

        if (e.key === "ArrowLeft") next = Math.max(min, clamped - step);
        else if (e.key === "ArrowRight") next = Math.min(max, clamped + step);
        else if (e.key === "Home") next = min;
        else if (e.key === "End") next = max;

        if (next !== null) {
            e.preventDefault();
            e.stopPropagation();
            onChange(next);
            onCommit?.(next);
        }
    };

    if (variant === "bar") {
        return (
            <div
                ref={trackRef}
                data-no-window-drag
                role="slider"
                tabIndex={disabled ? -1 : 0}
                aria-label={ariaLabel}
                aria-valuemin={Math.round(min * 100) / 100}
                aria-valuemax={Math.round(max * 100) / 100}
                aria-valuenow={Math.round(clamped * 100) / 100}
                aria-valuetext={ariaValueText}
                aria-disabled={disabled}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onKeyDown={handleKeyDown}
                className={`relative flex h-7 shrink-0 items-center justify-end overflow-hidden rounded-[8px] px-2.5 select-none ${
                    disabled ? "cursor-default opacity-50" : "cursor-ew-resize"
                } ${className}`}
                style={{
                    background: "var(--surface-control)",
                    border: "1px solid var(--border-subtle)",
                }}
            >
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-full rounded-[7px]"
                    style={{
                        background: "var(--surface-control-active)",
                        transformOrigin: "left center",
                        transform: `scaleX(${Math.max(0.06, ratio).toFixed(4)})`,
                        transition: dragging ? "none" : "transform var(--dur-micro) var(--ease-snap)",
                        willChange: "transform",
                    }}
                />
                {displayLabel && (
                    <span
                        className="relative z-10 tabular-nums text-[11px] leading-none font-medium"
                        style={{ color: "var(--ink-primary)" }}
                    >
                        {displayLabel}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div
            ref={trackRef}
            data-no-window-drag
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={ariaLabel}
            aria-valuemin={Math.round(min)}
            aria-valuemax={Math.round(max)}
            aria-valuenow={Math.round(clamped)}
            aria-valuetext={ariaValueText}
            aria-disabled={disabled}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            className={`group flex h-4 flex-1 items-center rounded-full ${className}`}
            style={{ cursor: disabled ? "default" : "pointer" }}
        >
            <div
                className="relative h-1 w-full rounded-full transition-[height] group-hover:h-1.5"
                style={{
                    background: "var(--surface-control)",
                    transitionDuration: "var(--dur-fast)",
                    transitionTimingFunction: "var(--ease-snap)",
                }}
            >
                <div
                    className="h-full w-full rounded-full"
                    style={{
                        background: "var(--ink-primary)",
                        transformOrigin: "left center",
                        transform: `scaleX(${ratio.toFixed(4)})`,
                        transition: dragging ? "none" : "transform 280ms var(--ease-settle)",
                        willChange: "transform",
                    }}
                />
                {!disabled && (
                    <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform ${
                            dragging ? "scale-115" : "scale-75 group-hover:scale-105 group-focus-visible:scale-105"
                        }`}
                        style={{
                            left: `${pct}%`,
                            background: "var(--ink-primary)",
                            boxShadow: "0 1px 4px rgba(0, 0, 0, 0.45)",
                            transitionDuration: "var(--dur-fast)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    />
                )}
            </div>
        </div>
    );
}
