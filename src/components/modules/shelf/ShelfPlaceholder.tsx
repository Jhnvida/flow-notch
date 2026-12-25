import { ArrowDownToLine } from "lucide-react";

export function ShelfPlaceholder() {
    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div
                data-layer="body"
                className="flex h-14 w-full items-center justify-center gap-2.5 rounded-[10px]"
                style={{
                    background: "var(--surface-subtle)",
                    border: "1px solid var(--rim-base)",
                }}
            >
                <ArrowDownToLine size={15} strokeWidth={1.6} style={{ color: "var(--ink-tertiary)" }} />
                <p className="text-[12px] leading-none" style={{ color: "var(--ink-secondary)" }}>
                    Arraste arquivos até aqui
                </p>
            </div>

            <div data-layer="footer" className="flex h-8 w-full items-center justify-between">
                <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                    0 arquivos na bandeja
                </span>

                <button
                    type="button"
                    disabled
                    className="flex h-7 items-center rounded-full px-3 text-[11px] font-medium opacity-45"
                    style={{
                        background: "var(--surface-elevated)",
                        color: "var(--ink-secondary)",
                    }}
                >
                    Limpar
                </button>
            </div>
        </div>
    );
}
