import { AlertCircleIcon, SparklesIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { type AgentActivityState, useAgentStore } from "../../../stores/useAgentStore";

interface AgentHookStatus {
    installed: boolean;
    antigravityInstalled: boolean;
    claudeCodeInstalled: boolean;
    endpoint: string;
}

function formatElapsed(startedAtMs: number, nowMs: number): string {
    const secs = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
    if (secs < 60) return `${secs}s`;
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}m ${String(rem).padStart(2, "0")}s`;
}

function stateLabel(state: AgentActivityState): string {
    switch (state) {
        case "thinking":
            return "Pensando";
        case "working":
            return "Executando";
        case "waiting":
            return "Aguardando";
        case "done":
            return "Concluído";
    }
}

export function AgentModule() {
    const sessions = useAgentStore((s) => s.sessions);
    const clearSessions = useAgentStore((s) => s.clearSessions);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [hookStatus, setHookStatus] = useState<AgentHookStatus | null>(null);
    const [busy, setBusy] = useState(false);
    const [hookError, setHookError] = useState<string | null>(null);

    const active = sessions[0] ?? null;
    const isRunning = active?.state === "thinking" || active?.state === "working";

    useEffect(() => {
        let cancelled = false;
        invoke<AgentHookStatus>("agent_get_hook_status")
            .then((st) => {
                if (!cancelled) setHookStatus(st);
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (!isRunning) return;
        const id = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [isRunning]);

    const handleToggleHooks = (enabled: boolean) => {
        setBusy(true);
        setHookError(null);
        void invoke<AgentHookStatus>("agent_set_hooks_enabled", { enabled })
            .then((next) => setHookStatus(next))
            .catch((err) => {
                setHookError(typeof err === "string" ? err : "Não foi possível atualizar os hooks.");
            })
            .finally(() => setBusy(false));
    };

    if (!active) {
        const connected = Boolean(hookStatus?.installed);
        return (
            <div className="flex h-full w-full flex-col justify-between gap-2">
                <div data-layer="body" className="flex min-h-0 flex-1 items-center gap-3 px-1">
                    <div
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px]"
                        style={{
                            background: "var(--surface-card)",
                            border: "1px solid var(--border-subtle)",
                            color: connected ? "var(--ink-primary)" : "var(--ink-tertiary)",
                        }}
                    >
                        <HugeiconsIcon icon={SparklesIcon} size={18} strokeWidth={1.7} />
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-center">
                        <p
                            className="truncate text-[14px] leading-snug font-semibold tracking-[-0.015em]"
                            style={{ color: "var(--ink-primary)" }}
                        >
                            {connected ? "Aguardando atividade" : "Agentes de IA"}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] leading-snug" style={{ color: "var(--ink-secondary)" }}>
                            {connected ? "Antigravity e Claude Code conectados" : "Acompanhe tarefas de agentes no notch"}
                        </p>
                    </div>
                </div>

                <div data-layer="footer" className="flex h-8 w-full shrink-0 items-center justify-between gap-2">
                    <span
                        className="inline-flex min-w-0 items-center gap-1.5 truncate text-[11px] leading-none"
                        style={{ color: hookError ? "var(--accent-destructive)" : "var(--ink-tertiary)" }}
                    >
                        {hookError ? (
                            <>
                                <HugeiconsIcon icon={AlertCircleIcon} size={12} strokeWidth={2} className="shrink-0" />
                                <span className="truncate">{hookError}</span>
                            </>
                        ) : connected ? (
                            "Hooks instalados"
                        ) : (
                            "Antigravity, Claude Code e Cursor"
                        )}
                    </span>

                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleHooks(!connected)}
                        className="flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,opacity,transform] outline-none enabled:hover:opacity-90 enabled:active:scale-[0.96] disabled:opacity-50"
                        style={{
                            background: connected ? "var(--surface-control)" : "var(--btn-primary-bg)",
                            color: connected ? "var(--ink-secondary)" : "var(--btn-primary-fg)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        {connected ? "Desconectar" : "Conectar"}
                    </button>
                </div>
            </div>
        );
    }

    const previousStep = active.recentSteps[1]?.label ?? null;

    return (
        <div className="flex h-full w-full flex-col justify-between gap-2">
            <div data-layer="body" className="flex min-h-0 flex-1 flex-col justify-center gap-1 px-1">
                <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate text-[12px] leading-none" style={{ color: "var(--ink-secondary)" }}>
                        <span className="font-medium" style={{ color: "var(--ink-primary)" }}>
                            {active.agent}
                        </span>
                        {active.project && <span style={{ color: "var(--ink-tertiary)" }}> · {active.project}</span>}
                    </p>

                    <span
                        className="shrink-0 text-[11px] leading-none font-medium"
                        style={{ color: isRunning ? "var(--ink-secondary)" : "var(--ink-tertiary)" }}
                    >
                        {stateLabel(active.state)}
                    </span>
                </div>

                <p
                    className="truncate text-[14px] leading-snug font-semibold tracking-[-0.015em]"
                    style={{ color: "var(--ink-primary)" }}
                    title={active.detail}
                >
                    {active.detail}
                </p>

                {previousStep && (
                    <p className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        Anterior: {previousStep}
                    </p>
                )}
            </div>

            <div data-layer="footer" className="flex h-8 w-full shrink-0 items-center justify-between gap-2">
                <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                    {isRunning
                        ? formatElapsed(active.startedAtMs, nowMs)
                        : sessions.length > 1
                          ? `${sessions.length} sessões recentes`
                          : "Atualizado agora"}
                </span>

                <button
                    type="button"
                    onClick={() => void clearSessions()}
                    className="flex h-8 cursor-pointer items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.96]"
                    style={{
                        background: "var(--surface-control)",
                        color: "var(--ink-secondary)",
                        transitionDuration: "var(--dur-micro)",
                        transitionTimingFunction: "var(--ease-snap)",
                    }}
                >
                    Limpar
                </button>
            </div>
        </div>
    );
}
