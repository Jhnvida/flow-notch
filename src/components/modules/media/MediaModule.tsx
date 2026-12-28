import gsap from "gsap";
import { Music, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatSeconds, useMediaStore } from "../../../stores/useMediaStore";
import { EASE_MORPH, EASE_SETTLE, EASE_SNAP, motionDuration, prefersReducedMotion } from "../../../styles/motion";
import { Button } from "../../ui/Button";
import { CrossfadeImage } from "../../ui/CrossfadeImage";
import { EmptyState } from "../../ui/EmptyState";
import { Slider } from "../../ui/Slider";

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

    const playIconRef = useRef<HTMLSpanElement>(null);
    const metaRef = useRef<HTMLDivElement>(null);
    const playInitRef = useRef(false);
    const prevTrackKeyRef = useRef(`${title}::${artist}`);
    const [displayPos, setDisplayPos] = useState(positionSecs);
    const [isScrubbing, setIsScrubbing] = useState(false);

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

    useEffect(() => {
        if (!isScrubbing) {
            setDisplayPos(positionSecs);
        }
    }, [positionSecs, lastUpdatedMs, isScrubbing]);

    useEffect(() => {
        if (!hasSession || !isPlaying || isScrubbing || durationSecs <= 0) return;

        const id = window.setInterval(() => {
            const elapsed = Math.max(0, (Date.now() - lastUpdatedMs) / 1000);
            setDisplayPos(Math.min(durationSecs, positionSecs + elapsed));
        }, 500);

        return () => window.clearInterval(id);
    }, [hasSession, isPlaying, isScrubbing, positionSecs, durationSecs, lastUpdatedMs]);

    if (!hasSession) {
        return (
            <div data-layer="body" className="flex h-full w-full items-center">
                <EmptyState
                    icon={<Music size={15} strokeWidth={1.75} />}
                    title="Nenhuma mídia ativa"
                    description="Reproduza áudio ou vídeo no Windows"
                />
            </div>
        );
    }

    const seekable = canSeek && durationSecs > 0;

    return (
        <div className="flex h-full w-full flex-col justify-between gap-2.5">
            <div data-layer="body" className="flex min-h-0 flex-1 items-center gap-3.5">
                {thumbnail ? (
                    <CrossfadeImage
                        src={thumbnail}
                        alt={title}
                        className="h-13 w-13 shrink-0 rounded-[10px]"
                        style={{
                            border: "1px solid var(--border-subtle)",
                            background: "var(--surface-card)",
                        }}
                    />
                ) : (
                    <div
                        aria-hidden="true"
                        className="flex h-13 w-13 shrink-0 items-center justify-center rounded-[10px]"
                        style={{
                            border: "1px solid var(--border-subtle)",
                            background: "var(--surface-card)",
                            color: "var(--ink-tertiary)",
                        }}
                    >
                        <Music size={18} strokeWidth={1.65} />
                    </div>
                )}

                <div ref={metaRef} className="flex min-w-0 flex-1 flex-col justify-center">
                    <p
                        className="font-display truncate text-[14px] leading-snug font-semibold tracking-[-0.015em]"
                        style={{ color: "var(--ink-primary)" }}
                    >
                        {title}
                    </p>
                    <p className="mt-0.5 truncate text-[13px] leading-snug" style={{ color: "var(--ink-secondary)" }}>
                        {artist || "Reproduzindo no Windows"}
                    </p>
                </div>
            </div>

            <div data-layer="footer" className="flex w-full shrink-0 flex-col gap-2">
                <div className="flex h-4 w-full items-center gap-2.5">
                    <span
                        className="w-8 shrink-0 tabular-nums text-[11px] leading-none"
                        style={{ color: "var(--ink-tertiary)" }}
                    >
                        {formatSeconds(displayPos)}
                    </span>

                    <Slider
                        value={displayPos}
                        min={0}
                        max={durationSecs > 0 ? durationSecs : 1}
                        step={SEEK_STEP_SECS}
                        disabled={!seekable}
                        ariaLabel="Progresso da mídia"
                        ariaValueText={`${formatSeconds(displayPos)} de ${formatSeconds(durationSecs)}`}
                        onChange={(val) => {
                            setIsScrubbing(true);
                            setDisplayPos(val);
                        }}
                        onCommit={(val) => {
                            setIsScrubbing(false);
                            setDisplayPos(val);
                            seek(val);
                        }}
                    />

                    <span
                        className="w-8 shrink-0 text-right tabular-nums text-[11px] leading-none"
                        style={{ color: "var(--ink-tertiary)" }}
                    >
                        {formatSeconds(durationSecs)}
                    </span>
                </div>

                <div className="flex h-8 w-full items-center justify-center gap-3">
                    <Button
                        variant="icon"
                        size="md"
                        disabled={!canPrevious}
                        onClick={previous}
                        aria-label="Faixa anterior"
                    >
                        <SkipBack size={15} strokeWidth={1.75} />
                    </Button>

                    <Button
                        variant="icon-primary"
                        size="md"
                        onClick={playPause}
                        aria-label={isPlaying ? "Pausar" : "Reproduzir"}
                    >
                        <span ref={playIconRef} className="inline-flex items-center justify-center">
                            {isPlaying ? (
                                <Pause size={14} strokeWidth={2.2} fill="currentColor" />
                            ) : (
                                <Play size={14} strokeWidth={2} className="translate-x-[0.5px]" fill="currentColor" />
                            )}
                        </span>
                    </Button>

                    <Button variant="icon" size="md" disabled={!canNext} onClick={next} aria-label="Próxima faixa">
                        <SkipForward size={15} strokeWidth={1.75} />
                    </Button>
                </div>
            </div>
        </div>
    );
}
