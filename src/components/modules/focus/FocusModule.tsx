import { useGSAP } from "@gsap/react";
import {
    Coffee01Icon,
    PauseIcon,
    PlayIcon,
    Rotate01Icon,
    Tick02Icon,
    VolumeHighIcon,
    VolumeMute02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import gsap from "gsap";
import { useEffect, useRef } from "react";
import { formatTimeMs, getPresetDurationsMs, useFocusStore, type FocusPreset } from "../../../stores/useFocusStore";
import {
    animateSlidingIndicator,
    EASE_MORPH,
    EASE_SETTLE,
    EASE_SNAP,
    motionDuration,
    prefersReducedMotion,
} from "../../../styles/motion";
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
    const timerDisplayRef = useRef<HTMLParagraphElement>(null);
    const ringWrapRef = useRef<HTMLDivElement>(null);
    const presetGroupRef = useRef<HTMLDivElement>(null);
    const presetIndicatorRef = useRef<HTMLSpanElement>(null);
    const presetIndicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const presetBtnRefs = useRef<Record<FocusPreset, HTMLButtonElement | null>>({ 25: null, 50: null });
    const presetInitRef = useRef(false);
    const actionInitRef = useRef(false);
    const prevStatusRef = useRef(status);

    useEffect(() => {
        if (!actionInitRef.current) {
            actionInitRef.current = true;
            prevStatusRef.current = status;
            return;
        }
        if (!actionIconRef.current) return;
        const reduced = prefersReducedMotion();
        gsap.fromTo(
            actionIconRef.current,
            { scale: reduced ? 1 : 0.84, autoAlpha: 0.65 },
            { scale: 1, autoAlpha: 1, duration: motionDuration(0.14), ease: EASE_SNAP, overwrite: "auto" },
        );

        const prev = prevStatusRef.current;
        prevStatusRef.current = status;
        if (
            ringWrapRef.current &&
            !reduced &&
            ((status === "running" && prev !== "running") || (status === "completed" && prev !== "completed"))
        ) {
            const peak = status === "completed" ? 1.075 : 1.05;
            gsap.timeline({ defaults: { overwrite: "auto" } })
                .to(ringWrapRef.current, { scale: peak, duration: 0.085, ease: EASE_SNAP })
                .to(ringWrapRef.current, { scale: 1, duration: 0.165, ease: EASE_MORPH });
        }
    }, [status]);

    useGSAP(
        () => {
            const ind = presetIndicatorRef.current;
            const btn = presetBtnRefs.current[preset];
            if (!ind || !btn) return;
            if (!presetInitRef.current) {
                gsap.set(ind, { x: btn.offsetLeft, width: btn.offsetWidth, scaleX: 1, scaleY: 1, autoAlpha: 1 });
                presetInitRef.current = true;
                return;
            }
            presetIndicatorTlRef.current?.kill();
            presetIndicatorTlRef.current = animateSlidingIndicator(ind, btn.offsetLeft, btn.offsetWidth, 1);

            if (timerDisplayRef.current) {
                const reduced = prefersReducedMotion();
                gsap.fromTo(
                    timerDisplayRef.current,
                    { autoAlpha: 0.55, y: reduced ? 0 : 2 },
                    {
                        autoAlpha: 1,
                        y: 0,
                        duration: motionDuration(0.15),
                        ease: EASE_SETTLE,
                        overwrite: "auto",
                    },
                );
            }
        },
        { scope: presetGroupRef, dependencies: [preset] },
    );

    useGSAP(
        () => () => {
            presetIndicatorTlRef.current?.kill();
            presetInitRef.current = false;
        },
        { scope: presetGroupRef },
    );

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
                    <div ref={ringWrapRef} className="shrink-0" style={{ willChange: "transform" }}>
                        <CircularProgress
                            progress={status === "completed" ? 1 : remainingProgress}
                            size={40}
                            strokeWidth={2.5}
                            muted={status === "idle" || status === "paused"}
                        >
                            {status === "completed" ? (
                                <HugeiconsIcon icon={Tick02Icon} size={14} strokeWidth={2.2} style={{ color: "var(--ink-primary)" }} />
                            ) : phase === "break" ? (
                                <HugeiconsIcon icon={Coffee01Icon} size={14} strokeWidth={1.75} style={{ color: "var(--ink-secondary)" }} />
                            ) : null}
                        </CircularProgress>
                    </div>

                    <div className="min-w-0">
                        <p
                            ref={timerDisplayRef}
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
                    ref={presetGroupRef}
                    role="group"
                    aria-label="Duração do ciclo"
                    className="relative inline-flex h-7.5 shrink-0 items-center rounded-full p-0.5"
                    style={{
                        background: "var(--surface-control)",
                        border: "1px solid var(--border-subtle)",
                    }}
                >
                    <span
                        ref={presetIndicatorRef}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-full"
                        style={{
                            background: "var(--surface-control-active)",
                            willChange: "transform, width",
                        }}
                    />
                    {PRESETS.map((value) => {
                        const isActive = preset === value;
                        return (
                            <button
                                key={value}
                                ref={(el) => {
                                    presetBtnRefs.current[value] = el;
                                }}
                                type="button"
                                aria-pressed={isActive}
                                onClick={() => setPreset(value)}
                                className="relative z-10 flex h-6.5 cursor-pointer items-center rounded-full px-2.5 text-[11px] leading-none font-medium transition-[color,transform] outline-none active:scale-[0.95]"
                                style={{
                                    color: isActive ? "var(--ink-primary)" : "var(--ink-secondary)",
                                    transitionDuration: "var(--dur-micro)",
                                    transitionTimingFunction: "var(--ease-snap)",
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
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.93]"
                        style={{
                            color: soundEnabled ? "var(--ink-secondary)" : "var(--ink-tertiary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        {soundEnabled ? (
                            <HugeiconsIcon icon={VolumeHighIcon} size={15} strokeWidth={1.7} />
                        ) : (
                            <HugeiconsIcon icon={VolumeMute02Icon} size={15} strokeWidth={1.7} />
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
                        onClick={handleResetOrSkip}
                        aria-label={status === "completed" ? "Pular pausa" : "Reiniciar ciclo"}
                        title={status === "completed" ? "Pular pausa" : "Reiniciar"}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,opacity,transform] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-control-hover) enabled:active:scale-[0.93] disabled:opacity-40"
                        style={{
                            background: "var(--surface-control)",
                            color: "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <HugeiconsIcon icon={Rotate01Icon} size={14} strokeWidth={1.8} />
                    </button>

                    <button
                        type="button"
                        onClick={toggleStartPause}
                        className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px] leading-none font-medium transition-[background-color,transform] outline-none hover:bg-(--btn-primary-hover) active:scale-[0.96]"
                        style={{
                            background: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={actionIconRef} className="inline-flex items-center justify-center">
                            {status === "running" ? (
                                <HugeiconsIcon icon={PauseIcon} size={12} strokeWidth={2.2} fill="currentColor" />
                            ) : status === "completed" ? (
                                <HugeiconsIcon icon={Coffee01Icon} size={13} strokeWidth={2} />
                            ) : (
                                <HugeiconsIcon icon={PlayIcon} size={12} strokeWidth={2} fill="currentColor" />
                            )}
                        </span>
                        {primaryLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
