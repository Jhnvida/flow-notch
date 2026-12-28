import { invoke } from "@tauri-apps/api/core";
import { Check, Clock, Sparkles } from "lucide-react";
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
        void invoke<AgentHookStatus>("agent_set_hooks_enabled", { enabled })
            .then((next) => setHookStatus(next))
            .catch(() => {})
            .finally(() => setBusy(false));
    };

    if (!active) {
        const connected = Boolean(hookStatus?.installed);
        return (
            <div className="flex h-full w-full flex-col justify-between">
                <div
                    data-layer="body"
                    className="flex h-14 w-full items-center justify-center gap-2 rounded-[8px]"
                    style={{
                        background: "var(--surface-subtle)",
                        border: "1px solid var(--rim-base)",
                    }}
                >
                    <Sparkles size={14} strokeWidth={1.7} style={{ color: "var(--ink-tertiary)" }} />
                    <span className="text-[13px]" style={{ color: "var(--ink-secondary)" }}>
                        {connected ? "Aguardando atividade da IA" : "Conecte seus agentes de IA"}
                    </span>
                </div>

                <div data-layer="footer" className="flex h-8 w-full items-center justify-between gap-2">
                    <span className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        {connected ? "Hooks ativos · Antigravity / Claude Code" : "Antigravity, Claude Code e Cursor"}
                    </span>

                    <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleHooks(!connected)}
                        className="flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,opacity,transform] outline-none enabled:active:scale-[0.96] disabled:opacity-50"
                        style={{
                            background: connected ? "var(--surface-elevated)" : "var(--btn-primary-bg)",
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

    const recentTrail = active.recentSteps.slice(1, 3);

    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div data-layer="body" className="flex min-h-0 flex-1 flex-col justify-center gap-1.5">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                        <span
                            aria-hidden="true"
                            className={`h-2 w-2 shrink-0 rounded-full ${isRunning ? "animate-pulse" : ""}`}
                            style={{
                                background: active.state === "done" ? "var(--ink-secondary)" : "var(--ink-primary)",
                                opacity: active.state === "done" ? 0.55 : 0.95,
                            }}
                        />
                        <span
                            className="truncate text-[13px] leading-none font-semibold"
                            style={{ color: "var(--ink-primary)" }}
                        >
                            {active.agent}
                        </span>
                        {active.project && (
                            <span
                                className="truncate rounded-[5px] px-1.5 py-0.5 text-[10px] leading-none font-medium"
                                style={{
                                    background: "var(--surface-elevated)",
                                    color: "var(--ink-secondary)",
                                }}
                            >
                                {active.project}
                            </span>
                        )}
                    </div>

                    <span
                        className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] leading-none font-medium"
                        style={{
                            background: "var(--surface-elevated)",
                            color: active.state === "done" ? "var(--ink-secondary)" : "var(--ink-primary)",
                        }}
                    >
                        {active.state === "done" ? (
                            <Check size={10} strokeWidth={2.3} />
                        ) : (
                            <Clock size={10} strokeWidth={2} />
                        )}
                        {stateLabel(active.state)}
                    </span>
                </div>

                <p
                    className="truncate text-[14px] leading-snug font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                    title={active.detail}
                >
                    {active.detail}
                </p>

                {recentTrail.length > 0 && (
                    <p className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        {recentTrail.map((s) => s.label).join(" · ")}
                    </p>
                )}
            </div>

            <div data-layer="footer" className="flex h-8 w-full items-center justify-between gap-2">
                <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                    {isRunning
                        ? `Em andamento · ${formatElapsed(active.startedAtMs, nowMs)}`
                        : sessions.length > 1
                          ? `${sessions.length} sessões recentes`
                          : "Atualizado agora"}
                </span>

                <button
                    type="button"
                    onClick={() => void clearSessions()}
                    className="flex h-8 cursor-pointer items-center rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,transform] outline-none hover:bg-(--surface-hover) active:scale-[0.96]"
                    style={{
                        background: "var(--surface-elevated)",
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
