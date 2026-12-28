export interface SwitchProps {
    checked: boolean;
    onChange: (next: boolean) => void;
    ariaLabel: string;
    disabled?: boolean;
}

export function Switch({ checked, onChange, ariaLabel, disabled = false }: SwitchProps) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={ariaLabel}
            disabled={disabled}
            data-no-window-drag
            onClick={() => onChange(!checked)}
            className="relative flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-[background-color,transform,opacity] outline-none enabled:active:scale-[0.95] disabled:cursor-not-allowed disabled:opacity-45"
            style={{
                background: checked ? "var(--btn-primary-bg)" : "var(--surface-control)",
                border: checked ? "1px solid transparent" : "1px solid var(--border-subtle)",
                transitionDuration: "var(--dur-fast)",
                transitionTimingFunction: "var(--ease-snap)",
            }}
        >
            <span
                aria-hidden="true"
                className="h-3.5 w-3.5 rounded-full transition-transform"
                style={{
                    background: checked ? "var(--btn-primary-fg)" : "var(--ink-secondary)",
                    transform: checked ? "translateX(16px)" : "translateX(1px)",
                    transitionDuration: "var(--dur-fast)",
                    transitionTimingFunction: "var(--ease-snap)",
                }}
            />
        </button>
    );
}
