import { Play, RotateCcw, Timer } from "lucide-react";

export function FocusPlaceholder() {
    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div data-layer="body" className="flex h-[56px] w-full items-center justify-between">
                <div className="flex items-center gap-3.5">
                    <div
                        className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px]"
                        style={{
                            background: "var(--surface-elevated)",
                            border: "1px solid var(--rim-base)",
                        }}
                    >
                        <Timer size={20} strokeWidth={1.6} style={{ color: "var(--ink-primary)" }} />
                    </div>

                    <div>
                        <p
                            className="tabular-nums text-[28px] leading-none font-medium tracking-[-0.03em]"
                            style={{ color: "var(--ink-primary)" }}
                        >
                            25:00
                        </p>
                        <p className="mt-1 text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                            Ciclo 1 de 4
                        </p>
                    </div>
                </div>

                <div
                    className="inline-flex h-[30px] items-center rounded-full p-[3px]"
                    style={{
                        background: "var(--surface-subtle)",
                        border: "1px solid var(--rim-base)",
                    }}
                >
                    <span
                        className="flex h-[22px] items-center rounded-full px-2.5 text-[11px] leading-none font-medium"
                        style={{
                            background: "var(--surface-elevated)",
                            color: "var(--ink-primary)",
                        }}
                    >
                        25m
                    </span>
                    <span
                        className="flex h-[22px] items-center rounded-full px-2.5 text-[11px] leading-none font-medium"
                        style={{ color: "var(--ink-secondary)" }}
                    >
                        50m
                    </span>
                </div>
            </div>

            <div data-layer="footer" className="flex h-[32px] w-full items-center justify-between">
                <span className="text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                    Pausa · 5 min
                </span>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        disabled
                        aria-label="Reiniciar ciclo"
                        className="flex h-8 w-8 items-center justify-center rounded-full opacity-50"
                        style={{
                            background: "var(--surface-elevated)",
                            color: "var(--ink-secondary)",
                        }}
                    >
                        <RotateCcw size={13} strokeWidth={1.7} />
                    </button>

                    <button
                        type="button"
                        disabled
                        className="flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] leading-none font-medium opacity-90"
                        style={{
                            background: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                        }}
                    >
                        <Play size={11} strokeWidth={2} fill="currentColor" />
                        Iniciar
                    </button>
                </div>
            </div>
        </div>
    );
}
