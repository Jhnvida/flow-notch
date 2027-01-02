import gsap from "gsap";
import { FolderOpen, Mic, MicOff, Music, Settings, Timer, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { formatTimeMs } from "../../stores/useFocusStore";
import type { PillId } from "../../stores/usePillsStore";
import { animateSlidingIndicator, EASE_FLUID, motionDuration, prefersReducedMotion } from "../../styles/motion";
import { Button } from "../ui/Button";
import type { MicHudState, VolumeHudState } from "./CompactNotchView";

export const MODULE_META: Record<PillId, { label: string; icon: typeof Music }> = {
    media: { label: "Mídia", icon: Music },
    shelf: { label: "Arquivos", icon: FolderOpen },
    focus: { label: "Foco", icon: Timer },
};

export const MODULE_ORDER: readonly PillId[] = ["media", "shelf", "focus"];

export interface NotchHeaderProps {
    expanded: boolean;
    activeModule: PillId;
    isSettingsOpen: boolean;
    volumeHud: VolumeHudState | null;
    mic: MicHudState;
    hasActiveFocus: boolean;
    isFocusRunning: boolean;
    focusRemainingMs: number;
    onSelectModule: (id: PillId) => void;
    onToggleSettings: () => void;
    onToggleMic: () => void;
    onToggleVolumeMute: () => void;
}

export function NotchHeader({
    expanded,
    activeModule,
    isSettingsOpen,
    volumeHud,
    mic,
    hasActiveFocus,
    isFocusRunning,
    focusRemainingMs,
    onSelectModule,
    onToggleSettings,
    onToggleMic,
    onToggleVolumeMute,
}: NotchHeaderProps) {
    const navIndicatorRef = useRef<HTMLSpanElement>(null);
    const navIndicatorTweenRef = useRef<gsap.core.Tween | null>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    const navBtnRefs = useRef<Record<PillId, HTMLButtonElement | null>>({
        media: null,
        shelf: null,
        focus: null,
    });
    const navInitRef = useRef(false);

    const showVolumeInline = Boolean(volumeHud && activeModule === "media" && !isSettingsOpen);
    const showTabs = expanded && !isSettingsOpen && !showVolumeInline;

    useLayoutEffect(() => {
        if (!showTabs) {
            navInitRef.current = false;
            return;
        }
        const ind = navIndicatorRef.current;
        const btn = navBtnRefs.current[activeModule];
        if (!ind || !btn) return;

        const syncIndicator = (animate: boolean) => {
            const x = btn.offsetLeft;
            const width = btn.offsetWidth;
            if (!animate) {
                gsap.set(ind, { x, width, autoAlpha: 1 });
                return;
            }
            navIndicatorTweenRef.current?.kill();
            navIndicatorTweenRef.current = animateSlidingIndicator(ind, x, width, 1);
        };

        const isSwitch = navInitRef.current;
        if (!isSwitch) {
            syncIndicator(false);
            navInitRef.current = true;
        } else {
            syncIndicator(true);

            const reduced = prefersReducedMotion();
            if (labelRef.current) {
                gsap.fromTo(
                    labelRef.current,
                    { autoAlpha: 0, x: reduced ? 0 : -3 },
                    {
                        autoAlpha: 1,
                        x: 0,
                        clearProps: "opacity,visibility,transform",
                        duration: motionDuration(0.18),
                        ease: EASE_FLUID,
                        overwrite: "auto",
                    },
                );
            }
        }

        const observer = new ResizeObserver(() => {
            syncIndicator(false);
        });
        observer.observe(btn);

        return () => {
            observer.disconnect();
        };
    }, [activeModule, showTabs]);

    useEffect(() => {
        return () => {
            navIndicatorTweenRef.current?.kill();
        };
    }, []);

    const micTitle = !mic.hasDevice
        ? "Nenhum microfone detectado"
        : mic.muted
          ? "Microfone silenciado — clique para ativar"
          : mic.inUse
            ? "Microfone em uso — clique para silenciar"
            : "Microfone pronto — clique para silenciar";

    return (
        <div
            data-layer="header"
            className="mb-3 grid h-7 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2"
        >
            <div className="flex min-w-0 items-center justify-start">
                {isSettingsOpen ? (
                    <span
                        className="truncate px-1 text-[12px] leading-none font-semibold tracking-[-0.01em]"
                        style={{ color: "var(--ink-primary)" }}
                    >
                        Configurações
                    </span>
                ) : !showVolumeInline && hasActiveFocus && activeModule !== "focus" ? (
                    <Button
                        variant="secondary"
                        size="sm"
                        data-no-window-drag
                        onClick={() => onSelectModule("focus")}
                        title="Ir para Foco em andamento"
                        className="h-7 px-2.5 text-[11px] tabular-nums"
                        style={{
                            color: isFocusRunning ? "var(--ink-primary)" : "var(--ink-secondary)",
                        }}
                    >
                        <Timer size={11} strokeWidth={1.85} />
                        {formatTimeMs(focusRemainingMs)}
                    </Button>
                ) : null}
            </div>

            <div className="flex items-center justify-center">
                {isSettingsOpen ? null : showVolumeInline && volumeHud ? (
                    <div role="status" aria-live="polite" className="flex w-[210px] items-center gap-2">
                        {(() => {
                            const pct = Math.round(volumeHud.level * 100);
                            const VolumeIcon = volumeHud.muted || pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;
                            return (
                                <>
                                    <Button
                                        variant="icon"
                                        size="sm"
                                        data-no-window-drag
                                        onClick={onToggleVolumeMute}
                                        aria-label={volumeHud.muted ? "Ativar som" : "Silenciar"}
                                        className="h-6 w-6"
                                    >
                                        <VolumeIcon
                                            size={13.5}
                                            strokeWidth={1.85}
                                            style={{
                                                color: volumeHud.muted ? "var(--ink-tertiary)" : "var(--ink-primary)",
                                            }}
                                        />
                                    </Button>
                                    <div
                                        className="relative h-1.5 flex-1 overflow-hidden rounded-full"
                                        style={{ background: "var(--surface-control)" }}
                                    >
                                        <div
                                            className="absolute inset-y-0 left-0 h-full w-full rounded-full"
                                            style={{
                                                background: "var(--ink-primary)",
                                                opacity: volumeHud.muted ? 0.35 : 0.92,
                                                transformOrigin: "left center",
                                                transform: `scaleX(${Math.max(0.04, volumeHud.level).toFixed(4)})`,
                                                transition: "transform var(--dur-micro) var(--ease-snap)",
                                            }}
                                        />
                                    </div>
                                    <span
                                        className="w-8 shrink-0 text-right tabular-nums text-[11px] leading-none font-medium"
                                        style={{ color: "var(--ink-secondary)" }}
                                    >
                                        {pct}%
                                    </span>
                                </>
                            );
                        })()}
                    </div>
                ) : (
                    <div
                        role="tablist"
                        aria-label="Módulos do FlowNotch"
                        data-no-window-drag
                        onKeyDown={(e) => {
                            const idx = MODULE_ORDER.indexOf(activeModule);
                            let nextIdx: number | null = null;
                            if (e.key === "ArrowRight") nextIdx = (idx + 1) % MODULE_ORDER.length;
                            else if (e.key === "ArrowLeft")
                                nextIdx = (idx - 1 + MODULE_ORDER.length) % MODULE_ORDER.length;
                            else if (e.key === "Home") nextIdx = 0;
                            else if (e.key === "End") nextIdx = MODULE_ORDER.length - 1;

                            if (nextIdx !== null) {
                                e.preventDefault();
                                const nextId = MODULE_ORDER[nextIdx];
                                onSelectModule(nextId);
                                navBtnRefs.current[nextId]?.focus();
                            }
                        }}
                        className="relative flex items-center gap-1"
                    >
                        <span
                            ref={navIndicatorRef}
                            aria-hidden="true"
                            className="glass-pill pointer-events-none absolute top-0 bottom-0 left-0 rounded-full"
                            style={{
                                background: "var(--surface-control-active)",
                                border: "1px solid var(--border-subtle)",
                                willChange: "transform, width",
                            }}
                        />
                        {MODULE_ORDER.map((id) => {
                            const meta = MODULE_META[id];
                            const Icon = meta.icon;
                            const isActive = activeModule === id;

                            return (
                                <button
                                    key={id}
                                    id={`notch-tab-${id}`}
                                    ref={(el) => {
                                        navBtnRefs.current[id] = el;
                                    }}
                                    type="button"
                                    role="tab"
                                    tabIndex={isActive ? 0 : -1}
                                    aria-selected={isActive}
                                    aria-controls={`notch-panel-${id}`}
                                    aria-label={meta.label}
                                    title={meta.label}
                                    onClick={() => onSelectModule(id)}
                                    className={`group relative z-10 flex h-7 cursor-pointer items-center justify-center rounded-full transition-[color,transform] outline-none hover:text-(--ink-primary) active:scale-[0.97] ${
                                        isActive ? "gap-1.5 px-2.5" : "w-7 px-0"
                                    }`}
                                    style={{
                                        color: isActive ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                        transitionDuration: "var(--dur-micro)",
                                        transitionTimingFunction: "var(--ease-fluid)",
                                    }}
                                >
                                    <span className="inline-flex shrink-0 items-center justify-center">
                                        <Icon size={13.5} strokeWidth={isActive ? 2 : 1.7} />
                                    </span>
                                    {isActive && (
                                        <span
                                            ref={labelRef}
                                            className="text-[11px] leading-none font-medium tracking-[-0.005em] whitespace-nowrap"
                                        >
                                            {meta.label}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-1">
                <Button
                    variant="icon"
                    size="sm"
                    active={mic.hasDevice && (mic.muted || mic.inUse)}
                    disabled={!mic.hasDevice}
                    data-no-window-drag
                    onClick={onToggleMic}
                    aria-label={micTitle}
                    aria-pressed={mic.hasDevice ? mic.muted : undefined}
                    title={micTitle}
                    style={mic.hasDevice && mic.muted ? { color: "var(--accent-destructive)" } : undefined}
                >
                    {mic.muted || !mic.hasDevice ? (
                        <MicOff size={13.5} strokeWidth={1.85} />
                    ) : (
                        <Mic size={13.5} strokeWidth={1.85} />
                    )}
                </Button>

                <Button
                    variant="icon"
                    size="sm"
                    active={isSettingsOpen}
                    onClick={onToggleSettings}
                    aria-label={isSettingsOpen ? "Fechar configurações" : "Abrir configurações"}
                    aria-pressed={isSettingsOpen}
                    title={isSettingsOpen ? "Voltar" : "Configurações"}
                >
                    <Settings
                        size={14}
                        strokeWidth={1.8}
                        className="transition-transform"
                        style={{
                            transform: isSettingsOpen ? "rotate(45deg)" : "rotate(0deg)",
                            transitionDuration: "var(--dur-base)",
                            transitionTimingFunction: "var(--ease-morph)",
                        }}
                    />
                </Button>
            </div>
        </div>
    );
}
