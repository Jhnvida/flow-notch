import gsap from "gsap";
import { Music, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatSeconds, useMediaStore } from "../../../stores/useMediaStore";
import { EASE_MORPH, EASE_SETTLE, EASE_SNAP, motionDuration, prefersReducedMotion } from "../../../styles/motion";
import { CrossfadeImage } from "../../ui/CrossfadeImage";

const SEEK_STEP_SECS = 5;

export function MediaModule() {
    const hasSession = useMediaStore((s) => s.hasSession);
    const title = useMediaStore((s) => s.title);
    const artist = useMediaStore((s) => s.artist);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const positionSecs = useMediaStore((s) => s.positionSecs);
    const durationSecs = useMediaStore((s) => s.durationSecs);
    const canSeek = useMediaStore((s) => s.canSeek);
    const canNext = useMediaStore((s) => s.canNext);
    const canPrevious = useMediaStore((s) => s.canPrevious);
    const lastUpdatedMs = useMediaStore((s) => s.lastUpdatedMs);

    const playPause = useMediaStore((s) => s.playPause);
    const next = useMediaStore((s) => s.next);
    const previous = useMediaStore((s) => s.previous);
    const seek = useMediaStore((s) => s.seek);

    const trackRef = useRef<HTMLDivElement>(null);
    const playIconRef = useRef<HTMLSpanElement>(null);
    const prevIconRef = useRef<HTMLSpanElement>(null);
    const nextIconRef = useRef<HTMLSpanElement>(null);
    const metaRef = useRef<HTMLDivElement>(null);
    const playInitRef = useRef(false);
    const prevTrackKeyRef = useRef(`${title}::${artist}`);
    const [displayPos, setDisplayPos] = useState(positionSecs);
    const [isDragging, setIsDragging] = useState(false);

    useEffect(() => {
        if (!playInitRef.current) {
            playInitRef.current = true;
            return;
        }
        if (!playIconRef.current) return;
        const reduced = prefersReducedMotion();
        if (reduced) {
            gsap.fromTo(
                playIconRef.current,
                { autoAlpha: 0.7 },
                { autoAlpha: 1, duration: motionDuration(0.1), ease: EASE_SNAP, overwrite: "auto" },
            );
            return;
        }
        gsap.timeline({ defaults: { overwrite: "auto" } })
            .fromTo(
                playIconRef.current,
                { scale: 0.84, autoAlpha: 0.65 },
                { scale: 1.04, autoAlpha: 1, duration: 0.08, ease: EASE_SNAP },
            )
            .to(playIconRef.current, { scale: 1, duration: 0.09, ease: EASE_MORPH });
    }, [isPlaying]);

    useEffect(() => {
        const key = `${title}::${artist}`;
        if (key === prevTrackKeyRef.current) return;
        prevTrackKeyRef.current = key;
        if (!metaRef.current || !hasSession) return;
        const reduced = prefersReducedMotion();
        gsap.fromTo(
            metaRef.current,
            { autoAlpha: 0.45, y: reduced ? 0 : 3 },
            {
                autoAlpha: 1,
                y: 0,
                duration: motionDuration(0.16),
                ease: EASE_SETTLE,
                overwrite: "auto",
            },
        );
    }, [title, artist, hasSession]);

    const kickSkip = (el: HTMLSpanElement | null, dir: -1 | 1) => {
        if (!el || prefersReducedMotion()) return;
        gsap.killTweensOf(el);
        gsap.timeline({ defaults: { overwrite: "auto" } })
            .to(el, { x: dir * 2.5, duration: 0.055, ease: EASE_SNAP })
            .to(el, { x: 0, duration: 0.11, ease: EASE_MORPH });
    };

    useEffect(() => {
        if (!isDragging) {
            setDisplayPos(positionSecs);
        }
    }, [positionSecs, lastUpdatedMs, isDragging]);

    useEffect(() => {
        if (!hasSession || !isPlaying || isDragging || durationSecs <= 0) return;

        const id = window.setInterval(() => {
            const elapsed = Math.max(0, (Date.now() - lastUpdatedMs) / 1000);
            setDisplayPos(Math.min(durationSecs, positionSecs + elapsed));
        }, 500);

        return () => window.clearInterval(id);
    }, [hasSession, isPlaying, isDragging, positionSecs, durationSecs, lastUpdatedMs]);

    const seekable = hasSession && canSeek && durationSecs > 0;
    const progressRatio = durationSecs > 0 ? Math.min(1, Math.max(0, displayPos / durationSecs)) : 0;
    const progressPct = progressRatio * 100;

    const computeSeekSecs = (clientX: number): number => {
        const el = trackRef.current;
        if (!el || durationSecs <= 0) return 0;
        const rect = el.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        return ratio * durationSecs;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!seekable) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDragging(true);
        setDisplayPos(computeSeekSecs(e.clientX));
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDragging) return;
        setDisplayPos(computeSeekSecs(e.clientX));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!isDragging) return;
        const target = computeSeekSecs(e.clientX);
        setIsDragging(false);
        setDisplayPos(target);
        seek(target);
    };

    const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (!seekable) return;
        let target: number | null = null;

        if (e.key === "ArrowLeft") {
            target = Math.max(0, displayPos - SEEK_STEP_SECS);
        } else if (e.key === "ArrowRight") {
            target = Math.min(durationSecs, displayPos + SEEK_STEP_SECS);
        } else if (e.key === "Home") {
            target = 0;
        } else if (e.key === "End") {
            target = durationSecs;
        }

        if (target !== null) {
            e.preventDefault();
            e.stopPropagation();
            setDisplayPos(target);
            seek(target);
        }
    };

    return (
        <div className="flex h-full w-full flex-col justify-between gap-2">
            <div data-layer="body" className="flex min-h-0 flex-1 items-center gap-3">
                {hasSession && thumbnail ? (
                    <CrossfadeImage
                        src={thumbnail}
                        alt={title}
                        className="h-11 w-11 shrink-0 rounded-[10px]"
                        style={{
                            border: "1px solid var(--rim-base)",
                            background: "var(--surface-subtle)",
                        }}
                    />
                ) : (
                    <div
                        aria-hidden="true"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px]"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-subtle)",
                            color: "var(--ink-tertiary)",
                        }}
                    >
                        <Music size={17} strokeWidth={1.65} />
                    </div>
                )}

                <div ref={metaRef} className="flex min-w-0 flex-1 flex-col justify-center">
                    <p
                        className="truncate text-[14px] leading-tight font-semibold tracking-[-0.015em]"
                        style={{ color: "var(--ink-primary)" }}
                    >
                        {hasSession ? title : "Nenhuma mídia ativa"}
                    </p>
                    <p className="mt-1 truncate text-[13px] leading-tight" style={{ color: "var(--ink-secondary)" }}>
                        {hasSession ? artist || "Reproduzindo no Windows" : "Reproduza áudio no Windows"}
                    </p>
                </div>
            </div>

            <div data-layer="footer" className="flex h-8 w-full shrink-0 items-center gap-3">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        {formatSeconds(displayPos)}
                    </span>

                    <div
                        ref={trackRef}
                        data-no-window-drag
                        role="slider"
                        tabIndex={seekable ? 0 : -1}
                        aria-label="Progresso da mídia"
                        aria-valuemin={0}
                        aria-valuemax={Math.round(durationSecs)}
                        aria-valuenow={Math.round(displayPos)}
                        aria-valuetext={`${formatSeconds(displayPos)} de ${formatSeconds(durationSecs)}`}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onKeyDown={handleSliderKeyDown}
                        className="group flex h-5 flex-1 items-center rounded-full"
                        style={{
                            cursor: seekable ? "pointer" : "default",
                        }}
                    >
                        <div
                            className="relative h-0.75 w-full rounded-full transition-[height] group-hover:h-1.25"
                            style={{
                                background: "var(--surface-elevated)",
                                transitionDuration: "var(--dur-fast)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <div
                                className="h-full w-full rounded-full"
                                style={{
                                    background: "var(--ink-primary)",
                                    transformOrigin: "left center",
                                    transform: `scaleX(${progressRatio.toFixed(4)})`,
                                    transition: isDragging ? "none" : "transform 300ms var(--ease-settle)",
                                    willChange: "transform",
                                }}
                            />
                            {seekable && (
                                <span
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform ${
                                        isDragging
                                            ? "scale-110"
                                            : "scale-0 group-hover:scale-100 group-focus-visible:scale-100"
                                    }`}
                                    style={{
                                        left: `${progressPct}%`,
                                        background: "var(--ink-primary)",
                                        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.4)",
                                        transitionDuration: "var(--dur-fast)",
                                        transitionTimingFunction: "var(--ease-snap)",
                                    }}
                                />
                            )}
                        </div>
                    </div>

                    <span className="tabular-nums text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        {formatSeconds(durationSecs)}
                    </span>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                    <button
                        type="button"
                        disabled={!hasSession || !canPrevious}
                        onClick={() => {
                            kickSkip(prevIconRef.current, -1);
                            previous();
                        }}
                        aria-label="Faixa anterior"
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,color,transform,opacity] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-hover) enabled:active:scale-[0.92] disabled:opacity-40"
                        style={{
                            color: "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={prevIconRef} className="inline-flex items-center justify-center">
                            <SkipBack size={14} strokeWidth={1.7} />
                        </span>
                    </button>

                    <button
                        type="button"
                        disabled={!hasSession}
                        onClick={playPause}
                        aria-label={isPlaying ? "Pausar" : "Reproduzir"}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,transform,opacity] outline-none enabled:cursor-pointer enabled:hover:bg-(--btn-primary-hover) enabled:active:scale-[0.92] disabled:opacity-60"
                        style={{
                            background: "var(--btn-primary-bg)",
                            color: "var(--btn-primary-fg)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={playIconRef} className="inline-flex items-center justify-center">
                            {isPlaying ? (
                                <Pause size={13} strokeWidth={2.2} fill="currentColor" />
                            ) : (
                                <Play size={14} strokeWidth={2} className="translate-x-[0.5px]" fill="currentColor" />
                            )}
                        </span>
                    </button>

                    <button
                        type="button"
                        disabled={!hasSession || !canNext}
                        onClick={() => {
                            kickSkip(nextIconRef.current, 1);
                            next();
                        }}
                        aria-label="Próxima faixa"
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-[background-color,color,transform,opacity] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-hover) enabled:active:scale-[0.92] disabled:opacity-40"
                        style={{
                            color: "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <span ref={nextIconRef} className="inline-flex items-center justify-center">
                            <SkipForward size={14} strokeWidth={1.7} />
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
