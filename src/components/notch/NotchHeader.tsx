import gsap from "gsap";
import { FolderOpen, Music, Settings, Timer, Volume1, Volume2, VolumeX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { formatTimeMs } from "../../stores/useFocusStore";
import type { PillId } from "../../stores/usePillsStore";
import {
    animateSlidingIndicator,
    EASE_MORPH,
    EASE_SETTLE,
    EASE_SNAP,
    motionDuration,
    prefersReducedMotion,
} from "../../styles/motion";
import { Button } from "../ui/Button";
import type { VolumeHudState } from "./CompactNotchView";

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
    hasActiveFocus: boolean;
    isFocusRunning: boolean;
    focusRemainingMs: number;
    onSelectModule: (id: PillId) => void;
    onToggleSettings: () => void;
}

function playTabIconPop(iconEl: HTMLElement, moduleId: PillId): gsap.core.Timeline {
    const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
    if (moduleId === "media") {
        tl.fromTo(
            iconEl,
            { scale: 0.84, y: 1.5, rotate: -10 },
            { scale: 1.12, y: -1.2, rotate: 5, duration: 0.14, ease: EASE_SNAP },
        ).to(iconEl, { scale: 1, y: 0, rotate: 0, duration: 0.18, ease: EASE_MORPH });
    } else if (moduleId === "focus") {
        tl.fromTo(iconEl, { scale: 0.86, rotate: -14 }, { scale: 1.1, rotate: 7, duration: 0.14, ease: EASE_SNAP }).to(
            iconEl,
            { scale: 1, rotate: 0, duration: 0.18, ease: EASE_MORPH },
        );
    } else {
        tl.fromTo(iconEl, { scale: 0.86, y: 1.5 }, { scale: 1.12, y: -1, duration: 0.14, ease: EASE_SNAP }).to(iconEl, {
            scale: 1,
            y: 0,
            duration: 0.18,
            ease: EASE_MORPH,
        });
    }
    return tl;
}

export function NotchHeader({
    expanded,
    activeModule,
    isSettingsOpen,
    volumeHud,
    hasActiveFocus,
    isFocusRunning,
    focusRemainingMs,
    onSelectModule,
    onToggleSettings,
}: NotchHeaderProps) {
    const navIndicatorRef = useRef<HTMLSpanElement>(null);
    const navIndicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const iconTlRef = useRef<gsap.core.Timeline | null>(null);
    const labelRef = useRef<HTMLSpanElement>(null);
    const navBtnRefs = useRef<Record<PillId, HTMLButtonElement | null>>({
        media: null,
        shelf: null,
        focus: null,
    });
    const navIconRefs = useRef<Record<PillId, HTMLSpanElement | null>>({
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
                gsap.set(ind, { x, width, scaleX: 1, scaleY: 1, autoAlpha: 1 });
                return;
            }
            navIndicatorTlRef.current?.kill();
            navIndicatorTlRef.current = animateSlidingIndicator(ind, x, width, 1);
        };

        const isSwitch = navInitRef.current;
        if (!isSwitch) {
            syncIndicator(false);
            navInitRef.current = true;
        } else {
            syncIndicator(true);

            const reduced = prefersReducedMotion();
            const iconEl = navIconRefs.current[activeModule];
            if (iconEl && !reduced) {
                iconTlRef.current?.kill();
                iconTlRef.current = playTabIconPop(iconEl, activeModule);
            }

            if (labelRef.current) {
                gsap.fromTo(
                    labelRef.current,
                    { autoAlpha: 0, x: reduced ? 0 : -5 },
                    {
                        autoAlpha: 1,
                        x: 0,
                        duration: motionDuration(0.24),
                        ease: EASE_SETTLE,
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
            navIndicatorTlRef.current?.kill();
            iconTlRef.current?.kill();
        };
    }, []);

    return (
        <div data-layer="header" className="mb-3 flex h-7 shrink-0 items-center justify-between gap-2">
            {isSettingsOpen ? (
                <span
                    className="px-1 text-[12px] leading-none font-semibold tracking-[-0.01em]"
                    style={{ color: "var(--ink-primary)" }}
                >
                    Configurações
                </span>
            ) : showVolumeInline && volumeHud ? (
                <div className="flex flex-1 items-center gap-2.5 pr-2">
                    {(() => {
                        const pct = Math.round(volumeHud.level * 100);
                        const VolumeIcon = volumeHud.muted || pct === 0 ? VolumeX : pct < 50 ? Volume1 : Volume2;
                        return (
                            <>
                                <VolumeIcon
                                    size={13.5}
                                    strokeWidth={1.85}
                                    className="shrink-0"
                                    style={{
                                        color: volumeHud.muted ? "var(--ink-tertiary)" : "var(--ink-primary)",
                                    }}
                                />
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
                        else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + MODULE_ORDER.length) % MODULE_ORDER.length;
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
                                ref={(el) => {
                                    navBtnRefs.current[id] = el;
                                }}
                                type="button"
                                role="tab"
                                tabIndex={isActive ? 0 : -1}
                                aria-selected={isActive}
                                aria-label={meta.label}
                                title={meta.label}
                                onClick={() => onSelectModule(id)}
                                className={`group relative z-10 flex h-7 cursor-pointer items-center justify-center rounded-full transition-[color,transform] outline-none hover:text-(--ink-primary) active:scale-[0.9] ${
                                    isActive ? "gap-1.5 px-2.5" : "w-7 px-0"
                                }`}
                                style={{
                                    color: isActive ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                    transitionDuration: "var(--dur-micro)",
                                    transitionTimingFunction: "var(--ease-snap)",
                                }}
                            >
                                <span
                                    ref={(el) => {
                                        navIconRefs.current[id] = el;
                                    }}
                                    className={`inline-flex shrink-0 items-center justify-center transition-transform ${
                                        isActive ? "" : "group-hover:-translate-y-[0.5px] group-hover:scale-[1.1]"
                                    }`}
                                    style={{
                                        transitionDuration: "var(--dur-micro)",
                                        transitionTimingFunction: "var(--ease-snap)",
                                        willChange: "transform",
                                    }}
                                >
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

            <div className="flex shrink-0 items-center gap-1.5">
                {!isSettingsOpen && !showVolumeInline && hasActiveFocus && activeModule !== "focus" && (
                    <button
                        type="button"
                        data-no-window-drag
                        onClick={() => onSelectModule("focus")}
                        title="Ir para Foco em andamento"
                        className="glass-pill flex h-6.5 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[11px] leading-none font-medium tabular-nums transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.95]"
                        style={{
                            background: "var(--surface-control)",
                            border: "1px solid var(--border-subtle)",
                            color: isFocusRunning ? "var(--ink-primary)" : "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        <Timer size={11} strokeWidth={1.85} />
                        {formatTimeMs(focusRemainingMs)}
                    </button>
                )}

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
