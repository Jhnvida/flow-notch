import { Volume1, Volume2, VolumeX } from "lucide-react";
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

function CompactVolumeHud({ vertical, volume }: { vertical: boolean; volume: VolumeHudState }) {
    const pct = Math.round(volume.level * 100);
    const VolumeIcon = volume.muted || pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-between gap-2 py-3">
                <span
                    className="tabular-nums text-[10px] leading-none font-medium"
                    style={{
                        color: "var(--ink-secondary)",
                        writingMode: "vertical-rl",
                        textOrientation: "mixed",
                    }}
                >
                    {pct}%
                </span>
                <div
                    className="relative flex w-1.5 flex-1 overflow-hidden rounded-full"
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
                    size={13}
                    strokeWidth={1.85}
                    style={{
                        color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)",
                        transform: "rotate(90deg)",
                    }}
                />
            </div>
        );
    }

    return (
        <div className="flex h-full w-full items-center gap-2.5 px-3">
            <VolumeIcon
                size={13.5}
                strokeWidth={1.85}
                className="shrink-0"
                style={{ color: volume.muted ? "var(--ink-tertiary)" : "var(--ink-primary)" }}
            />
            <div
                className="relative h-1.5 flex-1 overflow-hidden rounded-full"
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
                className="w-7 shrink-0 text-right tabular-nums text-[11px] leading-none font-medium"
                style={{ color: "var(--ink-secondary)" }}
            >
                {pct}%
            </span>
        </div>
    );
}

function CompactFocusAlert({ vertical, kind }: { vertical: boolean; kind: "focus-done" | "break-done" }) {
    const label = kind === "focus-done" ? "Foco concluído" : "Pausa concluída";

    if (vertical) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center py-3">
                <span
                    className="truncate text-[11px] leading-none font-medium tracking-[-0.01em]"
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
        <div className="flex h-full w-full items-center justify-center px-3">
            <span
                className="truncate text-[12px] leading-none font-medium tracking-[-0.01em]"
                style={{ color: "var(--ink-primary)" }}
            >
                {label}
            </span>
        </div>
    );
}

function IdleNotchPill({ vertical, hasShelfItems }: { vertical: boolean; hasShelfItems: boolean }) {
    return (
        <div className="relative flex h-full w-full items-center justify-center gap-1.5">
            <span
                aria-hidden="true"
                className={vertical ? "h-5 w-[2.5px] rounded-full" : "h-[2.5px] w-5 rounded-full"}
                style={{
                    background: "var(--ink-tertiary)",
                    opacity: 0.45,
                }}
            />
            {hasShelfItems && (
                <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full"
                    style={{
                        background: "var(--ink-secondary)",
                        opacity: 0.78,
                    }}
                />
            )}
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
            className="h-5 w-5 shrink-0 rounded-[6px]"
            style={{ border: "1px solid var(--rim-base)" }}
        />
    ) : null;

    if (vertical) {
        return (
            <div className="relative flex h-full w-full flex-col items-center justify-between gap-2 py-2.5">
                <div className="flex min-h-0 flex-1 flex-col items-center gap-1.5 overflow-hidden">
                    {cover}
                    <span
                        className="min-h-0 overflow-hidden text-ellipsis whitespace-nowrap text-[11px] leading-[1.2] font-medium tracking-[-0.01em]"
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

                <span aria-hidden="true" className="h-px w-3.5 shrink-0" style={{ background: "var(--rim-subtle)" }} />

                <div className="flex shrink-0 flex-col items-center gap-1.5">
                    <CircularProgress
                        progress={remainingProgress}
                        size={14}
                        strokeWidth={1.8}
                        muted={focusStatus === "paused"}
                    />
                    <span
                        className="tabular-nums text-[11px] leading-none font-medium tracking-[-0.02em]"
                        style={{
                            color: focusStatus === "paused" ? "var(--ink-secondary)" : "var(--ink-primary)",
                            writingMode: "vertical-rl",
                            textOrientation: "mixed",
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
                    className="truncate text-[12px] leading-[1.2] font-medium tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    {title}
                </span>
            </div>

            <MediaWaveform levels={audioLevels} isPlaying={isPlaying} />

            <span aria-hidden="true" className="h-3.5 w-px shrink-0" style={{ background: "var(--rim-subtle)" }} />

            <div className="flex shrink-0 items-center gap-1.5">
                <CircularProgress
                    progress={remainingProgress}
                    size={14}
                    strokeWidth={1.8}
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
    hasShelfItems: boolean;
}

export function CompactNotchView({
    vertical,
    volumeHud,
    focusCompletionAlert,
    showMediaCompact,
    showFocusCompact,
    hasShelfItems,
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
    return <IdleNotchPill vertical={vertical} hasShelfItems={hasShelfItems} />;
}
