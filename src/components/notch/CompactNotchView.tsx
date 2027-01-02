import { FolderOpen, Mic, MicOff, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { formatTimeMs, useFocusStore, type FocusCompletionAlert } from "../../stores/useFocusStore";
import { useMediaStore } from "../../stores/useMediaStore";
import { CircularProgress } from "../modules/focus/CircularProgress";
import { CompactFocus } from "../modules/focus/CompactFocus";
import { CompactMedia, MediaWaveform } from "../modules/media/CompactMedia";
import { CrossfadeImage } from "../ui/CrossfadeImage";

export interface VolumeHudState {
    level: number;
    muted: boolean;
}

export interface MicHudState {
    inUse: boolean;
    muted: boolean;
    hasDevice: boolean;
}

function formatClock(date: Date): { hh: string; mm: string } {
    return {
        hh: String(date.getHours()).padStart(2, "0"),
        mm: String(date.getMinutes()).padStart(2, "0"),
    };
}

function useCompactClock() {
    const [clock, setClock] = useState(() => formatClock(new Date()));

    useEffect(() => {
        const update = () => setClock(formatClock(new Date()));
        const id = window.setInterval(update, 15_000);
        return () => window.clearInterval(id);
    }, []);

    return clock;
}

function CompactVolumeHud({ vertical, volume }: { vertical: boolean; volume: VolumeHudState }) {
    const pct = Math.round(volume.level * 100);
    const VolumeIcon = volume.muted || pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;

    if (vertical) {
        return (
            <div
                role="status"
                aria-live="polite"
                aria-label={`Volume ${volume.muted ? "silenciado" : `${pct}%`}`}
                className="flex h-full w-full flex-col items-center justify-between gap-2 py-2.5"
            >
                <span
                    className="tabular-nums text-[9.5px] leading-none font-medium"
                    style={{ color: "var(--ink-secondary)" }}
                >
                    {pct}
                </span>
                <div
                    className="relative flex w-1 flex-1 overflow-hidden rounded-full"
                    style={{ background: "var(--surface-control)" }}
                >
                    <div
                        className="absolute inset-x-0 bottom-0 h-full w-full rounded-full"
                        style={{
                            background: "var(--ink-primary)",
                            opacity: volume.muted ? 0.35 : 0.92,
                            transformOrigin: "bottom center",
                            transform: `scaleY(${Math.max(0.04, volume.level).toFixed(4)})`,
                            transition: "transform var(--dur-micro) var(--ease-snap)",
                        }}
                    />
                </div>
                <VolumeIcon
                    size={12}
                    strokeWidth={1.85}
                    style={{ color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)" }}
                />
            </div>
        );
    }

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label={`Volume ${volume.muted ? "silenciado" : `${pct}%`}`}
            className="flex h-full w-full items-center gap-2.5 px-3"
        >
            <VolumeIcon
                size={12.5}
                strokeWidth={1.85}
                className="shrink-0"
                style={{ color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)" }}
            />
            <div
                className="relative h-1 flex-1 overflow-hidden rounded-full"
                style={{ background: "var(--surface-control)" }}
            >
                <div
                    className="absolute inset-y-0 left-0 h-full w-full rounded-full"
                    style={{
                        background: "var(--ink-primary)",
                        opacity: volume.muted ? 0.35 : 0.92,
                        transformOrigin: "left center",
                        transform: `scaleX(${Math.max(0.04, volume.level).toFixed(4)})`,
                        transition: "transform var(--dur-micro) var(--ease-snap)",
                    }}
                />
            </div>
            <span
                className="w-7 shrink-0 text-right tabular-nums text-[10.5px] leading-none font-medium"
                style={{ color: "var(--ink-secondary)" }}
            >
                {pct}%
            </span>
        </div>
    );
}

function CompactFocusAlert({ vertical, kind }: { vertical: boolean; kind: "focus-done" | "break-done" }) {
    const label = kind === "focus-done" ? "Foco concluído · Pausa?" : "Pausa concluída";

    if (vertical) {
        return (
            <div role="status" aria-live="polite" className="flex h-full w-full flex-col items-center justify-center py-2.5">
                <span
                    className="truncate text-[10.5px] leading-none font-medium tracking-[-0.01em]"
                    style={{
                        color: "var(--ink-primary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {label}
                </span>
            </div>
        );
    }

    return (
        <div role="status" aria-live="polite" className="flex h-full w-full items-center justify-center px-3">
            <span
                className="truncate text-[11.5px] leading-none font-medium tracking-[-0.01em]"
                style={{ color: "var(--ink-primary)" }}
            >
                {label}
            </span>
        </div>
    );
}

function IdleNotchPill({
    vertical,
    shelfItemCount,
    mic,
    onToggleMic,
}: {
    vertical: boolean;
    shelfItemCount: number;
    mic: MicHudState;
    onToggleMic: () => void;
}) {
    const clock = useCompactClock();
    const showMic = mic.hasDevice && (mic.inUse || mic.muted);
    const MicIcon = mic.muted ? MicOff : Mic;

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-between py-2.5">
                <div className="flex h-4 items-center justify-center">
                    {shelfItemCount > 0 && (
                        <span
                            className="inline-flex items-center gap-0.5 tabular-nums text-[9.5px] leading-none font-medium"
                            style={{ color: "var(--ink-secondary)" }}
                            title={`${shelfItemCount} ${shelfItemCount === 1 ? "item" : "itens"} na bandeja`}
                        >
                            {shelfItemCount}
                        </span>
                    )}
                </div>

                <div
                    className="flex flex-col items-center gap-0.5 tabular-nums text-[10px] leading-none font-medium tracking-[-0.02em]"
                    style={{ color: "var(--ink-secondary)" }}
                >
                    <span>{clock.hh}</span>
                    <span>{clock.mm}</span>
                </div>

                <div className="flex h-4 items-center justify-center">
                    {showMic && (
                        <button
                            type="button"
                            data-no-window-drag
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleMic();
                            }}
                            aria-label={mic.muted ? "Ativar microfone" : "Silenciar microfone"}
                            aria-pressed={mic.muted}
                            className="flex h-4.5 w-4.5 cursor-pointer items-center justify-center rounded-full transition-colors outline-none hover:bg-(--surface-control-hover)"
                            style={{ color: mic.muted ? "var(--accent-destructive)" : "var(--ink-primary)" }}
                        >
                            <MicIcon size={11} strokeWidth={1.9} />
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="grid h-full w-full grid-cols-[1fr_auto_1fr] items-center px-3">
            <div className="flex items-center justify-start">
                {shelfItemCount > 0 && (
                    <span
                        className="inline-flex items-center gap-1 tabular-nums text-[10.5px] leading-none font-medium"
                        style={{ color: "var(--ink-secondary)" }}
                        title={`${shelfItemCount} ${shelfItemCount === 1 ? "item" : "itens"} na bandeja`}
                    >
                        <FolderOpen size={10.5} strokeWidth={1.85} />
                        {shelfItemCount}
                    </span>
                )}
            </div>

            <span
                className="tabular-nums text-[11px] leading-none font-medium tracking-[0.01em]"
                style={{ color: "var(--ink-secondary)" }}
            >
                {clock.hh}:{clock.mm}
            </span>

            <div className="flex items-center justify-end">
                {showMic && (
                    <button
                        type="button"
                        data-no-window-drag
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggleMic();
                        }}
                        aria-label={mic.muted ? "Ativar microfone" : "Silenciar microfone"}
                        aria-pressed={mic.muted}
                        title={
                            mic.muted
                                ? "Microfone silenciado — clique para ativar"
                                : "Microfone em uso — clique para silenciar"
                        }
                        className="glass-pill flex h-5.5 cursor-pointer items-center justify-center rounded-full px-1.5 transition-colors outline-none hover:bg-(--surface-control-hover)"
                        style={{
                            background: "var(--surface-control-active)",
                            border: "1px solid var(--border-subtle)",
                            color: mic.muted ? "var(--accent-destructive)" : "var(--ink-primary)",
                        }}
                    >
                        <MicIcon size={11.5} strokeWidth={1.9} />
                    </button>
                )}
            </div>
        </div>
    );
}

function CompactDuo({ vertical }: { vertical: boolean }) {
    const title = useMediaStore((s) => s.title);
    const thumbnail = useMediaStore((s) => s.thumbnail);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const audioLevels = useMediaStore((s) => s.audioLevels);

    const focusStatus = useFocusStore((s) => s.status);
    const durationMs = useFocusStore((s) => s.durationMs);
    const remainingMs = useFocusStore((s) => s.remainingMs);
    const remainingProgress = durationMs > 0 ? Math.min(1, Math.max(0, remainingMs / durationMs)) : 0;

    const cover = thumbnail ? (
        <CrossfadeImage
            src={thumbnail}
            className="h-4 w-4 shrink-0 rounded-[4px]"
            style={{ border: "1px solid var(--rim-base)" }}
        />
    ) : null;

    if (vertical) {
        return (
            <div className="relative flex h-full w-full flex-col items-center justify-between gap-2 py-2.5">
                <div className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-hidden">
                    {cover}
                    <span
                        className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[10.5px] leading-[1.2] font-medium tracking-[-0.01em]"
                        style={{
                            color: "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
                        }}
                    >
                        {title}
                    </span>
                </div>

                <MediaWaveform levels={audioLevels} isPlaying={isPlaying} vertical />

                <span aria-hidden="true" className="h-px w-3 shrink-0" style={{ background: "var(--rim-subtle)" }} />

                <div className="flex shrink-0 flex-col items-center gap-1">
                    <CircularProgress
                        progress={remainingProgress}
                        size={13}
                        strokeWidth={1.7}
                        muted={focusStatus === "paused"}
                    />
                    <span
                        className="tabular-nums text-[9.5px] leading-none font-medium tracking-[-0.02em]"
                        style={{
                            color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                        }}
                    >
                        {formatTimeMs(remainingMs)}
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
                {cover}
                <span
                    className="truncate text-[11.5px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>

            <MediaWaveform levels={audioLevels} isPlaying={isPlaying} />

            <span aria-hidden="true" className="h-3 w-px shrink-0" style={{ background: "var(--rim-subtle)" }} />

            <div className="flex shrink-0 items-center gap-1.5">
                <CircularProgress
                    progress={remainingProgress}
                    size={13}
                    strokeWidth={1.7}
                    muted={focusStatus === "paused"}
                />
                <span
                    className="tabular-nums text-[11px] leading-none font-medium tracking-[-0.02em]"
                    style={{
                        color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                    }}
                >
                    {formatTimeMs(remainingMs)}
                </span>
            </div>
        </div>
    );
}

export interface CompactNotchViewProps {
    vertical: boolean;
    volumeHud: VolumeHudState | null;
    focusCompletionAlert: FocusCompletionAlert | null;
    showMediaCompact: boolean;
    showFocusCompact: boolean;
    shelfItemCount: number;
    mic: MicHudState;
    onToggleMic: () => void;
}

export function CompactNotchView({
    vertical,
    volumeHud,
    focusCompletionAlert,
    showMediaCompact,
    showFocusCompact,
    shelfItemCount,
    mic,
    onToggleMic,
}: CompactNotchViewProps) {
    if (volumeHud) {
        return <CompactVolumeHud vertical={vertical} volume={volumeHud} />;
    }
    if (focusCompletionAlert) {
        return <CompactFocusAlert vertical={vertical} kind={focusCompletionAlert.kind} />;
    }
    if (showMediaCompact && showFocusCompact) {
        return <CompactDuo vertical={vertical} />;
    }
    if (showMediaCompact) {
        return <CompactMedia vertical={vertical} />;
    }
    if (showFocusCompact) {
        return <CompactFocus vertical={vertical} />;
    }
    return (
        <IdleNotchPill
            vertical={vertical}
            shelfItemCount={shelfItemCount}
            mic={mic}
            onToggleMic={onToggleMic}
        />
    );
}
