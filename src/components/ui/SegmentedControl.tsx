import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef } from "react";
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
    const indicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const btnRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
    const initRef = useRef(false);

    useGSAP(
        () => {
            const ind = indicatorRef.current;
            const btn = btnRefs.current[value];
            if (!ind || !btn) return;
            if (!initRef.current) {
                gsap.set(ind, { x: btn.offsetLeft, width: btn.offsetWidth, scaleX: 1, scaleY: 1, autoAlpha: 1 });
                initRef.current = true;
                return;
            }
            indicatorTlRef.current?.kill();
            indicatorTlRef.current = animateSlidingIndicator(ind, btn.offsetLeft, btn.offsetWidth, 1);
        },
        { scope: groupRef, dependencies: [value] },
    );

    useGSAP(
        () => () => {
            indicatorTlRef.current?.kill();
            initRef.current = false;
        },
        { scope: groupRef },
    );

    const isPill = shape === "pill";
    const outerRadius = isPill ? "rounded-full h-7.5 p-0.5" : "rounded-[8px] h-7 p-0.5";
    const innerRadius = isPill ? "rounded-full h-6.5 px-2.5" : "rounded-[6px] h-6 px-2";

    return (
        <div
            ref={groupRef}
            role="group"
            aria-label={ariaLabel}
            data-no-window-drag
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
                className={`glass-pill pointer-events-none absolute top-0.5 bottom-0.5 left-0 ${isPill ? "rounded-full" : "rounded-[6px]"}`}
                style={{
                    background: "var(--surface-control-active)",
                    willChange: "transform, width",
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
                        className={`relative z-10 flex w-full cursor-pointer items-center justify-center text-[11px] leading-none font-medium transition-[color,transform] outline-none active:scale-[0.95] ${innerRadius}`}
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
