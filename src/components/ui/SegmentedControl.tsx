import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { animateSlidingIndicator } from "../../styles/motion";

export interface SegmentedOption<T extends string | number> {
    id: T;
    label: string;
}

export interface SegmentedControlProps<T extends string | number> {
    options: readonly SegmentedOption<T>[];
    value: T;
    onChange: (next: T) => void;
    ariaLabel: string;
    shape?: "pill" | "rounded";
    className?: string;
}

export function SegmentedControl<T extends string | number>({
    options,
    value,
    onChange,
    ariaLabel,
    shape = "rounded",
    className = "",
}: SegmentedControlProps<T>) {
    const groupRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLSpanElement>(null);
    const indicatorTweenRef = useRef<gsap.core.Tween | null>(null);
    const btnRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
    const initRef = useRef(false);

    useGSAP(
        () => {
            const ind = indicatorRef.current;
            const btn = btnRefs.current[value];
            if (!ind || !btn) return;
            const x = Math.round(btn.offsetLeft);
            const width = Math.round(btn.offsetWidth);
            if (!initRef.current) {
                gsap.set(ind, { x, width, autoAlpha: 1 });
                initRef.current = true;
                return;
            }
            indicatorTweenRef.current?.kill();
            indicatorTweenRef.current = animateSlidingIndicator(ind, x, width, 1);
        },
        { scope: groupRef, dependencies: [value] },
    );

    useEffect(() => {
        const group = groupRef.current;
        if (!group) return;
        const ro = new ResizeObserver(() => {
            const ind = indicatorRef.current;
            const btn = btnRefs.current[value];
            if (!ind || !btn) return;
            gsap.set(ind, {
                x: Math.round(btn.offsetLeft),
                width: Math.round(btn.offsetWidth),
                autoAlpha: 1,
            });
        });
        ro.observe(group);
        return () => ro.disconnect();
    }, [value]);

    useGSAP(
        () => () => {
            indicatorTweenRef.current?.kill();
            initRef.current = false;
        },
        { scope: groupRef },
    );

    const isPill = shape === "pill";
    const outerRadius = isPill ? "rounded-full h-7 p-0.5" : "rounded-[8px] h-7 p-0.5";
    const innerRadius = isPill ? "rounded-full h-full px-3" : "rounded-[6px] h-full px-2";

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const idx = options.findIndex((o) => o.id === value);
        if (idx < 0) return;
        let nextIdx: number | null = null;
        if (e.key === "ArrowRight") nextIdx = (idx + 1) % options.length;
        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + options.length) % options.length;
        else if (e.key === "Home") nextIdx = 0;
        else if (e.key === "End") nextIdx = options.length - 1;

        if (nextIdx !== null) {
            e.preventDefault();
            const nextOpt = options[nextIdx];
            onChange(nextOpt.id);
            btnRefs.current[nextOpt.id]?.focus();
        }
    };

    return (
        <div
            ref={groupRef}
            role="group"
            aria-label={ariaLabel}
            data-no-window-drag
            onKeyDown={handleKeyDown}
            className={`relative grid shrink-0 items-center ${outerRadius} ${className}`}
            style={{
                gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
                background: "var(--surface-control)",
                border: "1px solid var(--border-subtle)",
            }}
        >
            <span
                ref={indicatorRef}
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0 ${isPill ? "rounded-full" : "rounded-[6px]"}`}
                style={{
                    background: "var(--surface-control-active)",
                    border: "1px solid var(--border-subtle)",
                    boxShadow: "inset 0 1px 0 var(--glass-control-highlight)",
                }}
            />
            {options.map((opt) => {
                const active = value === opt.id;
                return (
                    <button
                        key={String(opt.id)}
                        ref={(el) => {
                            btnRefs.current[opt.id] = el;
                        }}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(opt.id)}
                        className={`relative z-10 flex w-full cursor-pointer items-center justify-center text-center text-[11px] leading-none font-medium tabular-nums transition-colors outline-none ${innerRadius}`}
                        style={{
                            color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}
