import type { ButtonHTMLAttributes, CSSProperties, Ref } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "icon" | "icon-primary";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    active?: boolean;
    ref?: Ref<HTMLButtonElement>;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary:
        "rounded-full font-medium enabled:hover:bg-(--btn-primary-hover) enabled:active:scale-[0.97] disabled:opacity-35",
    secondary:
        "rounded-full font-medium enabled:hover:bg-(--surface-control-hover) enabled:active:scale-[0.97] disabled:opacity-40",
    ghost: "rounded-full font-medium enabled:hover:bg-(--surface-control-hover) enabled:active:scale-[0.97] disabled:opacity-35",
    icon: "rounded-full enabled:hover:bg-(--surface-control-hover) enabled:hover:text-(--ink-primary) enabled:active:scale-[0.96] disabled:opacity-35",
    "icon-primary":
        "rounded-full enabled:hover:bg-(--btn-primary-hover) enabled:active:scale-[0.96] disabled:opacity-35",
};

const SIZE_CLASSES: Record<ButtonVariant, Record<ButtonSize, string>> = {
    primary: {
        sm: "h-7 px-3 text-[12px] gap-1.5",
        md: "h-8 px-4 text-[13px] gap-1.5",
    },
    secondary: {
        sm: "h-7 px-3 text-[12px] gap-1.5",
        md: "h-8 px-3.5 text-[13px] gap-1.5",
    },
    ghost: {
        sm: "h-7 px-2.5 text-[11px] gap-1.5",
        md: "h-8 px-3 text-[13px] gap-1.5",
    },
    icon: {
        sm: "h-7 w-7",
        md: "h-8 w-8",
    },
    "icon-primary": {
        sm: "h-7 w-7",
        md: "h-8 w-8",
    },
};

function getVariantStyle(variant: ButtonVariant, active: boolean): CSSProperties {
    switch (variant) {
        case "primary":
        case "icon-primary":
            return {
                background: "var(--btn-primary-bg)",
                color: "var(--btn-primary-fg)",
                boxShadow: "0 2px 10px rgba(0, 0, 0, 0.24)",
            };
        case "secondary":
            return {
                background: active ? "var(--surface-control-active)" : "var(--surface-control)",
                color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                border: "1px solid var(--border-subtle)",
                boxShadow: "inset 0 1px 0 var(--glass-control-highlight)",
            };
        case "ghost":
        case "icon":
            return {
                background: active ? "var(--surface-control-active)" : "transparent",
                color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                border: active ? "1px solid var(--border-subtle)" : "1px solid transparent",
                boxShadow: active ? "inset 0 1px 0 var(--glass-control-highlight)" : undefined,
            };
    }
}

export function Button({
    variant = "secondary",
    size = "md",
    active = false,
    className = "",
    style,
    type = "button",
    ref,
    ...rest
}: ButtonProps) {
    return (
        <button
            ref={ref}
            type={type}
            className={`inline-flex shrink-0 items-center justify-center leading-none transition-[background-color,color,transform,opacity] outline-none enabled:cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[variant][size]} ${className}`}
            style={{
                transitionDuration: "var(--dur-micro)",
                transitionTimingFunction: "var(--ease-snap)",
                ...getVariantStyle(variant, active),
                ...style,
            }}
            {...rest}
        />
    );
}
