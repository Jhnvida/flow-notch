import { Music2, Play, SkipBack, SkipForward } from "lucide-react";

export function MediaPlaceholder() {
    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div data-layer="body" className="flex h-[56px] w-full items-center gap-3.5">
                <div
                    className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[12px]"
                    style={{
                        background: "var(--surface-elevated)",
                        border: "1px solid var(--rim-base)",
                    }}
                >
                    <Music2 size={20} strokeWidth={1.6} style={{ color: "var(--ink-tertiary)" }} />
                </div>

                <div className="min-w-0 flex-1">
                    <p
                        className="truncate text-[14px] leading-tight font-semibold tracking-[-0.015em]"
                        style={{ color: "var(--ink-primary)" }}
                    >
                        Nenhuma mídia ativa
                    </p>
                    <p className="mt-1 truncate text-[12px] leading-tight" style={{ color: "var(--ink-secondary)" }}>
                        Reproduza áudio no Windows para controlar aqui
                    </p>
                </div>
            </div>

            <div data-layer="footer" className="flex h-[32px] w-full items-center gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        0:00
                    </span>
                    <div className="h-[3px] flex-1 rounded-full" style={{ background: "var(--surface-elevated)" }} />
                    <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        0:00
                    </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        disabled
                        aria-label="Faixa anterior"
                        className="flex h-7 w-7 items-center justify-center rounded-full opacity-50"
                        style={{ color: "var(--ink-secondary)" }}
                    >
                        <SkipBack size={14} strokeWidth={1.7} />
                    </button>
                    <button
                        type="button"
                        disabled
                        aria-label="Reproduzir"
                        className="flex h-8 w-8 items-center justify-center rounded-full opacity-90"
                        style={{
                            background: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                        }}
                    >
                        <Play size={14} strokeWidth={2} className="translate-x-[0.5px]" fill="currentColor" />
                    </button>
                    <button
                        type="button"
                        disabled
                        aria-label="Próxima faixa"
                        className="flex h-7 w-7 items-center justify-center rounded-full opacity-50"
                        style={{ color: "var(--ink-secondary)" }}
                    >
                        <SkipForward size={14} strokeWidth={1.7} />
                    </button>
                </div>
            </div>
        </div>
    );
}
