import gsap from "gsap";
import { Check, Coffee, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatTimeMs, getPresetDurationsMs, useFocusStore, type FocusPreset } from "../../../stores/useFocusStore";
import { EASE_FLUID, ISLAND_MOTION, motionDuration, prefersReducedMotion } from "../../../styles/motion";
import { Button } from "../../ui/Button";
import { SegmentedControl, type SegmentedOption } from "../../ui/SegmentedControl";
import { CircularProgress } from "./CircularProgress";

const PRESET_OPTIONS: readonly SegmentedOption<FocusPreset>[] = [
    { id: 25, label: "25m" },
    { id: 50, label: "50m" },
];

export function FocusModule() {
    const preset = useFocusStore((s) => s.preset);
    const phase = useFocusStore((s) => s.phase);
    const status = useFocusStore((s) => s.status);
    const cycle = useFocusStore((s) => s.cycle);
    const totalCycles = useFocusStore((s) => s.totalCycles);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);

    const setPreset = useFocusStore((s) => s.setPreset);
    const toggleStartPause = useFocusStore((s) => s.toggleStartPause);
    const reset = useFocusStore((s) => s.reset);
    const skipToNextFocus = useFocusStore((s) => s.skipToNextFocus);

    const actionIconRef = useRef<HTMLSpanElement>(null);
    const timerDisplayRef = useRef<HTMLParagraphElement>(null);
    const actionInitRef = useRef(false);
    const presetInitRef = useRef(false);

    useEffect(() => {
        if (!actionInitRef.current) {
            actionInitRef.current = true;
            return;
        }
        if (!actionIconRef.current) return;
        const reduced = prefersReducedMotion();
        gsap.fromTo(
            actionIconRef.current,
            { scale: reduced ? 1 : 0.92, autoAlpha: 0.65 },
            {
                scale: 1,
                autoAlpha: 1,
                clearProps: "opacity,visibility,transform",
                duration: motionDuration(ISLAND_MOTION.microState.duration),
                ease: ISLAND_MOTION.microState.ease,
                overwrite: "auto",
            },
        );
    }, [status]);

    useEffect(() => {
        if (!presetInitRef.current) {
            presetInitRef.current = true;
            return;
        }
        if (!timerDisplayRef.current) return;
        gsap.fromTo(
            timerDisplayRef.current,
            { autoAlpha: 0.55 },
            {
                autoAlpha: 1,
                clearProps: "opacity,visibility",
                duration: motionDuration(0.16),
                ease: EASE_FLUID,
                overwrite: "auto",
            },
        );
    }, [preset]);

    const handleResetOrSkip = () => {
        if (status === "completed") {
            skipToNextFocus();
        } else {
            reset();
        }
    };

    const breakMinutes = getPresetDurationsMs(preset).breakMs / 60000;
    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    const subtitle = (() => {
        if (status === "completed") return "Ciclo concluído";
        if (phase === "break") {
            return status === "paused" ? "Pausa pausada" : "Pausa";
        }
        if (status === "running") return "Em foco";
        if (status === "paused") return "Pausado";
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
        <div className="flex h-full w-full flex-col justify-between gap-3">
            <div data-layer="body" className="flex min-h-0 flex-1 w-full items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4">
                    <div className="shrink-0">
                        <CircularProgress
                            progress={status === "completed" ? 1 : remainingProgress}
                            size={44}
                            strokeWidth={2.5}
                            muted={status === "idle" || status === "paused"}
                            showKnob={status === "running"}
                        >
                            {status === "completed" ? (
                                <Check size={14} strokeWidth={2.2} style={{ color: "var(--ink-primary)" }} />
                            ) : phase === "break" ? (
                                <Coffee size={13} strokeWidth={1.7} style={{ color: "var(--ink-secondary)" }} />
                            ) : null}
                        </CircularProgress>
                    </div>

                    <div className="min-w-0">
                        <p
                            ref={timerDisplayRef}
                            className="font-display tabular-nums text-[28px] leading-none font-medium tracking-[-0.03em]"
                            style={{ color: "var(--ink-primary)" }}
                        >
                            {formatTimeMs(remainingMs)}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2">
                            <p className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                                {subtitle}
                            </p>
                            <div
                                aria-label={`Ciclo ${cycle} de ${totalCycles}`}
                                className="flex shrink-0 items-center gap-1"
                            >
                                {Array.from({ length: totalCycles }, (_, idx) => {
                                    const step = idx + 1;
                                    const completed = step < cycle || (step === cycle && status === "completed");
                                    const current = step === cycle && status !== "completed";
                                    return (
                                        <span
                                            key={step}
                                            aria-hidden="true"
                                            className="h-1.25 w-1.25 rounded-full transition-opacity"
                                            style={{
                                                background: "var(--ink-primary)",
                                                opacity: completed ? 0.92 : current ? 0.55 : 0.18,
                                                transitionDuration: "var(--dur-fast)",
                                            }}
                                        />
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>

                <SegmentedControl
                    options={PRESET_OPTIONS}
                    value={preset}
                    onChange={setPreset}
                    ariaLabel="Duração do ciclo"
                    shape="pill"
                />
            </div>

            <div data-layer="footer" className="flex h-8 w-full items-center justify-between gap-3">
                <span className="truncate text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                    Pausa · {breakMinutes} min
                </span>

                <div className="flex shrink-0 items-center gap-2">
                    <Button
                        variant="secondary"
                        size="md"
                        disabled={!isResettable}
                        onClick={handleResetOrSkip}
                        aria-label={status === "completed" ? "Pular pausa" : "Reiniciar ciclo"}
                        title={status === "completed" ? "Pular pausa" : "Reiniciar"}
                        className="w-8 px-0"
                    >
                        <RotateCcw size={13.5} strokeWidth={1.75} />
                    </Button>

                    <Button variant="primary" size="md" onClick={toggleStartPause}>
                        <span ref={actionIconRef} className="inline-flex items-center justify-center">
                            {status === "running" ? (
                                <Pause size={11.5} strokeWidth={2.2} fill="currentColor" />
                            ) : status === "completed" ? (
                                <Coffee size={12.5} strokeWidth={2} />
                            ) : (
                                <Play size={11.5} strokeWidth={2} className="translate-x-[0.5px]" fill="currentColor" />
                            )}
                        </span>
                        {primaryLabel}
                    </Button>
                </div>
            </div>
        </div>
    );
}
