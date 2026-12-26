import gsap from "gsap";
import { Check, Coffee, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatTimeMs, getPresetDurationsMs, useFocusStore, type FocusPreset } from "../../../stores/useFocusStore";
import { FLOW_EASE } from "../../../styles/motion";
import { CircularProgress } from "./CircularProgress";

const PRESETS: FocusPreset[] = [25, 50];

export function FocusModule() {
    const preset = useFocusStore((s) => s.preset);
    const phase = useFocusStore((s) => s.phase);
    const status = useFocusStore((s) => s.status);
    const cycle = useFocusStore((s) => s.cycle);
    const totalCycles = useFocusStore((s) => s.totalCycles);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);
    const soundEnabled = useFocusStore((s) => s.soundEnabled);

    const setPreset = useFocusStore((s) => s.setPreset);
    const toggleStartPause = useFocusStore((s) => s.toggleStartPause);
    const reset = useFocusStore((s) => s.reset);
    const skipToNextFocus = useFocusStore((s) => s.skipToNextFocus);
    const toggleSound = useFocusStore((s) => s.toggleSound);
    const actionIconRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (!actionIconRef.current) return;
        gsap.fromTo(
            actionIconRef.current,
            { scale: 0.82, autoAlpha: 0.65 },
            { scale: 1, autoAlpha: 1, duration: 0.18, ease: FLOW_EASE, overwrite: "auto" },
        );
    }, [status]);

    const breakMinutes = getPresetDurationsMs(preset).breakMs / 60000;
    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    const subtitle = (() => {
        if (status === "completed") return "Ciclo concluído";
        if (phase === "break") {
            return status === "paused" ? `Pausa pausada · ${cycle}/${totalCycles}` : `Pausa · ${cycle}/${totalCycles}`;
        }
        if (status === "running") return `Em foco · ${cycle}/${totalCycles}`;
        if (status === "paused") return `Pausado · ${cycle}/${totalCycles}`;
        return `Ciclo ${cycle} de ${totalCycles}`;
    })();

    const primaryLabel = (() => {
        if (status === "completed") return "Iniciar pausa";
        if (status === "running") return "Pausar";
        if (status === "paused") return "Retomar";
        return "Iniciar";
    })();

    const isResettable = status !== "idle" || phase === "break";

    return (
        <div className="flex h-full w-full flex-col justify-between">
            <div data-layer="body" className="flex h-14 w-full items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3.5">
                    <CircularProgress
                        progress={status === "completed" ? 1 : remainingProgress}
                        size={40}
                        strokeWidth={2.5}
                        muted={status === "idle" || status === "paused"}
                    >
                        {status === "completed" ? (
                            <Check size={14} strokeWidth={2} style={{ color: "var(--ink-primary)" }} />
                        ) : phase === "break" ? (
                            <Coffee size={13} strokeWidth={1.7} style={{ color: "var(--ink-secondary)" }} />
                        ) : null}
                    </CircularProgress>

                    <div className="min-w-0">
                        <p
                            className="tabular-nums text-[28px] leading-none font-medium tracking-[-0.03em]"
                            style={{ color: "var(--ink-primary)" }}
                        >
                            {formatTimeMs(remainingMs)}
                        </p>
                        <p className="mt-1 truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                            {subtitle}
                        </p>
                    </div>
                </div>

                <div
                    role="group"
                    aria-label="Duração do ciclo"
                    className="inline-flex h-7.5 shrink-0 items-center rounded-full p-0.75"
                    style={{
                        background: "var(--surface-subtle)",
                        border: "1px solid var(--rim-base)",
                    }}
                >
                    {PRESETS.map((value) => {
                        const isActive = preset === value;
                        return (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setPreset(value)}
                                className="flex h-5.5 cursor-pointer items-center rounded-full px-2.5 text-[11px] leading-none font-medium transition-[background-color,color,transform] duration-150 outline-none active:scale-[0.96]"
                                style={{
                                    background: isActive ? "var(--surface-elevated)" : "transparent",
                                    color: isActive ? "var(--ink-primary)" : "var(--ink-secondary)",
                                }}
                            >
                                {value}m
                            </button>
                        );
                    })}
                </div>
            </div>

            <div data-layer="footer" className="flex h-8 w-full items-center justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                        type="button"
                        onClick={toggleSound}
                        aria-label={soundEnabled ? "Silenciar alerta" : "Ativar alerta sonoro"}
                        title={soundEnabled ? "Som ativado" : "Som silenciado"}
                        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color] duration-150 outline-none hover:bg-(--surface-hover)"
                        style={{
                            color: soundEnabled ? "var(--ink-secondary)" : "var(--ink-tertiary)",
                        }}
                    >
                        {soundEnabled ? (
                            <Volume2 size={14} strokeWidth={1.6} />
                        ) : (
                            <VolumeX size={14} strokeWidth={1.6} />
                        )}
                    </button>

                    <span className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        Pausa · {breakMinutes} min
                    </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        disabled={!isResettable}
                        onClick={status === "completed" ? skipToNextFocus : reset}
                        aria-label={status === "completed" ? "Pular pausa" : "Reiniciar ciclo"}
                        title={status === "completed" ? "Pular pausa" : "Reiniciar"}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,opacity,transform] duration-150 outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-hover) enabled:active:scale-[0.95] disabled:opacity-40"
                        style={{
                            background: "var(--surface-elevated)",
                            color: "var(--ink-secondary)",
                        }}
                    >
                        <RotateCcw size={13} strokeWidth={1.7} />
                    </button>

                    <button
                        type="button"
                        onClick={toggleStartPause}
                        className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12px] leading-none font-medium transition-[background-color,transform] duration-150 outline-none hover:bg-(--btn-primary-hover) active:scale-[0.97]"
                        style={{
                            background: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                        }}
                    >
                        <span ref={actionIconRef} className="inline-flex items-center justify-center">
                            {status === "running" ? (
                                <Pause size={11} strokeWidth={2.2} fill="currentColor" />
                            ) : status === "completed" ? (
                                <Coffee size={12} strokeWidth={2} />
                            ) : (
                                <Play size={11} strokeWidth={2} fill="currentColor" />
                            )}
                        </span>
                        {primaryLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
