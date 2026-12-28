import { useGSAP } from "@gsap/react";
import { invoke } from "@tauri-apps/api/core";
import gsap from "gsap";
import { useCallback, useEffect, useRef, useState } from "react";
import { type PillId, type PillsSettings, usePillsStore } from "../../../stores/usePillsStore";
import { animateSlidingIndicator } from "../../../styles/motion";
import type { AnchorPosition } from "../../../types";
import type { ShortcutStatus } from "../../../utils/shortcuts";
import { ShortcutRecorder } from "./ShortcutRecorder";

interface AppSettings {
    theme: "smoked" | "crystal" | "system";
    monitorIndex: number;
    topMargin: number;
    autoHideFullscreen: boolean;
    autostart: boolean;
    globalShortcut: string;
    anchor: AnchorPosition;
    pills: PillsSettings;
    opacity: number;
}

interface MonitorInfo {
    index: number;
    label: string;
    width: number;
    height: number;
    isPrimary: boolean;
}

const THEME_OPTIONS: { id: AppSettings["theme"]; label: string }[] = [
    { id: "smoked", label: "Preto" },
    { id: "crystal", label: "Claro" },
    { id: "system", label: "Sistema" },
];

const PILL_TOGGLES: { id: PillId; label: string }[] = [
    { id: "media", label: "Mídia" },
    { id: "shelf", label: "Arquivos" },
    { id: "focus", label: "Foco" },
];

const MIN_OPACITY = 0.45;
const MAX_OPACITY = 1.0;

function GlassSwitch({
    checked,
    onChange,
    label,
}: {
    checked: boolean;
    onChange: (next: boolean) => void;
    label: string;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            data-no-window-drag
            onClick={() => onChange(!checked)}
            className="group relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-[background-color,border-color,transform] outline-none active:scale-[0.96]"
            style={{
                background: checked ? "var(--btn-primary-bg)" : "var(--settings-control)",
                border: `1px solid ${checked ? "transparent" : "var(--settings-border)"}`,
                transitionDuration: "var(--dur-fast)",
                transitionTimingFunction: "var(--ease-snap)",
            }}
        >
            <span
                aria-hidden="true"
                className="block h-3.5 w-3.5 rounded-full transition-[transform,background-color] group-active:scale-x-110"
                style={{
                    background: checked ? "var(--btn-primary-fg)" : "var(--ink-secondary)",
                    transform: checked ? "translateX(15px)" : "translateX(0px)",
                    transitionDuration: "180ms",
                    transitionTimingFunction: "var(--ease-morph)",
                    willChange: "transform",
                }}
            />
        </button>
    );
}

function ThemeSegmentedControl({
    value,
    onChange,
}: {
    value: AppSettings["theme"];
    onChange: (theme: AppSettings["theme"]) => void;
}) {
    const groupRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLSpanElement>(null);
    const indicatorTlRef = useRef<gsap.core.Timeline | null>(null);
    const btnRefs = useRef<Record<AppSettings["theme"], HTMLButtonElement | null>>({
        smoked: null,
        crystal: null,
        system: null,
    });
    const initRef = useRef(false);

    useGSAP(
        () => {
            const ind = indicatorRef.current;
            const btn = btnRefs.current[value];
            if (!ind || !btn) return;
            if (!initRef.current) {
                gsap.set(ind, { x: btn.offsetLeft, width: btn.offsetWidth, scaleX: 1, scaleY: 1, autoAlpha: 1 });
                initRef.current = true;
                return;
            }
            indicatorTlRef.current?.kill();
            indicatorTlRef.current = animateSlidingIndicator(ind, btn.offsetLeft, btn.offsetWidth, 1);
        },
        { scope: groupRef, dependencies: [value] },
    );

    useGSAP(
        () => () => {
            indicatorTlRef.current?.kill();
            initRef.current = false;
        },
        { scope: groupRef },
    );

    return (
        <div
            ref={groupRef}
            className="relative inline-flex h-6.5 items-center rounded-[7px] p-0.5"
            style={{
                background: "var(--settings-control)",
            }}
        >
            <span
                ref={indicatorRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 rounded-[5px]"
                style={{
                    background: "var(--settings-control-active)",
                    willChange: "transform, width",
                }}
            />
            {THEME_OPTIONS.map((opt) => {
                const active = value === opt.id;
                return (
                    <button
                        key={opt.id}
                        ref={(el) => {
                            btnRefs.current[opt.id] = el;
                        }}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onChange(opt.id)}
                        className="relative z-10 h-5 cursor-pointer rounded-[5px] px-2 text-[11px] leading-none font-medium transition-[color,transform] outline-none active:scale-[0.95]"
                        style={{
                            color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    >
                        {opt.label}
                    </button>
                );
            })}
        </div>
    );
}

function OpacitySlider({
    value,
    onPreview,
    onCommit,
}: {
    value: number;
    onPreview: (next: number) => void;
    onCommit: (next: number) => void;
}) {
    const trackRef = useRef<HTMLDivElement>(null);
    const [dragging, setDragging] = useState(false);

    const clamped = Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, value));
    const ratio = (clamped - MIN_OPACITY) / (MAX_OPACITY - MIN_OPACITY);
    const pct = ratio * 100;
    const displayPct = Math.round(clamped * 100);

    const computeOpacity = (clientX: number): number => {
        const el = trackRef.current;
        if (!el) return clamped;
        const rect = el.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const raw = MIN_OPACITY + ratio * (MAX_OPACITY - MIN_OPACITY);
        return Math.round(raw * 100) / 100;
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
        onPreview(computeOpacity(e.clientX));
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging) return;
        onPreview(computeOpacity(e.clientX));
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragging) return;
        const finalVal = computeOpacity(e.clientX);
        setDragging(false);
        onPreview(finalVal);
        onCommit(finalVal);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        let next: number | null = null;
        if (e.key === "ArrowLeft") next = Math.max(MIN_OPACITY, Math.round((clamped - 0.05) * 100) / 100);
        else if (e.key === "ArrowRight") next = Math.min(MAX_OPACITY, Math.round((clamped + 0.05) * 100) / 100);
        else if (e.key === "Home") next = MIN_OPACITY;
        else if (e.key === "End") next = MAX_OPACITY;

        if (next !== null) {
            e.preventDefault();
            e.stopPropagation();
            onPreview(next);
            onCommit(next);
        }
    };

    return (
        <div className="flex items-center gap-2.5" data-no-window-drag>
            <div
                ref={trackRef}
                role="slider"
                tabIndex={0}
                aria-label="Opacidade das pílulas"
                aria-valuemin={Math.round(MIN_OPACITY * 100)}
                aria-valuemax={100}
                aria-valuenow={displayPct}
                aria-valuetext={`${displayPct}%`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onKeyDown={handleKeyDown}
                className="group flex h-6 w-28 cursor-pointer items-center rounded-full"
            >
                <div
                    className="relative h-1 w-full rounded-full transition-[height] group-hover:h-1.25"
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
                            transform: `scaleX(${ratio.toFixed(4)})`,
                            transition: dragging ? "none" : "transform var(--dur-micro) var(--ease-snap)",
                            willChange: "transform",
                        }}
                    />
                    <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform ${
                            dragging ? "scale-115" : "scale-100 group-hover:scale-105"
                        }`}
                        style={{
                            left: `${pct}%`,
                            background: "var(--ink-primary)",
                            boxShadow: "0 1px 4px rgba(0, 0, 0, 0.45)",
                            transitionDuration: "var(--dur-micro)",
                            transitionTimingFunction: "var(--ease-snap)",
                        }}
                    />
                </div>
            </div>

            <span
                className="w-8 text-right tabular-nums text-[11px] font-medium"
                style={{ color: "var(--ink-secondary)" }}
            >
                {displayPct}%
            </span>
        </div>
    );
}

export function SettingsModule() {
    const [settings, setSettings] = useState<AppSettings | null>(null);
    const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
    const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus | null>(null);
    const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;

        Promise.all([
            invoke<AppSettings>("settings_get"),
            invoke<MonitorInfo[]>("settings_list_monitors"),
            invoke<ShortcutStatus>("shortcut_get_status"),
        ])
            .then(([cfg, mons, sc]) => {
                if (cancelled) return;
                setSettings(cfg);
                setMonitors(mons);
                setShortcutStatus(sc);
                if (typeof cfg.opacity === "number") {
                    usePillsStore.getState().setOpacity(cfg.opacity);
                }
                if (sc.error) {
                    setShortcutFeedback(sc.error);
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, []);

    const persistPatch = useCallback((patch: Partial<AppSettings>) => {
        setSettings((prev) => {
            if (!prev) return prev;
            const next: AppSettings = { ...prev, ...patch };
            void invoke<AppSettings>("settings_update", { newSettings: next })
                .then((saved) => setSettings(saved))
                .catch(() => {});
            return next;
        });
    }, []);

    const handleTogglePill = (id: PillId) => {
        if (!settings) return;
        const current = settings.pills[id];
        const enabledCount = Object.values(settings.pills).filter((p) => p.enabled).length;
        if (current.enabled && enabledCount <= 1) return;

        persistPatch({
            pills: {
                ...settings.pills,
                [id]: { ...current, enabled: !current.enabled },
            },
        });
    };

    const handleCycleMonitor = () => {
        if (!settings || monitors.length <= 1) return;
        const nextIndex = (settings.monitorIndex + 1) % monitors.length;
        persistPatch({ monitorIndex: nextIndex });
    };

    const currentMonitor = monitors.find((m) => m.index === settings?.monitorIndex) ?? monitors[0] ?? null;

    const monitorShortLabel = currentMonitor
        ? `Monitor ${currentMonitor.index + 1}${currentMonitor.isPrimary ? " (Principal)" : ""}`
        : "Principal";

    if (!settings) {
        return (
            <div className="flex h-full w-full items-center justify-center">
                <span className="text-[13px]" style={{ color: "var(--ink-tertiary)" }}>
                    Carregando preferências…
                </span>
            </div>
        );
    }

    const keepVisibleFullscreen = !settings.autoHideFullscreen;
    const enabledCount = Object.values(settings.pills).filter((p) => p.enabled).length;

    return (
        <div className="shelf-scroll flex h-full w-full flex-col gap-3 overflow-y-auto pr-0.5" data-no-window-drag>
            <section aria-label="Interface" className="flex flex-col gap-1.5">
                <h3 className="px-1 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    Interface
                </h3>

                <div
                    className="flex flex-col rounded-[10px]"
                    style={{
                        background: "var(--settings-card)",
                        border: "1px solid var(--settings-border)",
                    }}
                >
                    <div className="flex h-9 items-center justify-between gap-2 px-3">
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Pílulas ativas
                        </span>
                        <div className="inline-flex items-center gap-1">
                            {PILL_TOGGLES.map((pill) => {
                                const active = settings.pills[pill.id].enabled;
                                const isLastActive = active && enabledCount <= 1;
                                return (
                                    <button
                                        key={pill.id}
                                        type="button"
                                        disabled={isLastActive}
                                        aria-pressed={active}
                                        onClick={() => handleTogglePill(pill.id)}
                                        className="h-6.5 cursor-pointer rounded-[6px] px-2 text-[11px] leading-none font-medium transition-[background-color,color,opacity,transform] outline-none enabled:hover:bg-(--settings-control-hover) enabled:active:scale-[0.95] disabled:cursor-default disabled:opacity-75"
                                        style={{
                                            background: active
                                                ? "var(--settings-control-active)"
                                                : "var(--settings-control)",
                                            color: active ? "var(--ink-primary)" : "var(--ink-tertiary)",
                                            transitionDuration: "var(--dur-micro)",
                                            transitionTimingFunction: "var(--ease-snap)",
                                        }}
                                    >
                                        {pill.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div
                        className="flex h-9 items-center justify-between gap-2 border-t px-3"
                        style={{ borderColor: "var(--settings-border)" }}
                    >
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Tema
                        </span>
                        <ThemeSegmentedControl value={settings.theme} onChange={(theme) => persistPatch({ theme })} />
                    </div>

                    <div
                        className="flex h-9 items-center justify-between gap-2 border-t px-3"
                        style={{ borderColor: "var(--settings-border)" }}
                    >
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Opacidade
                        </span>
                        <OpacitySlider
                            value={settings.opacity ?? 1}
                            onPreview={(next) => {
                                usePillsStore.getState().setOpacity(next);
                                setSettings((prev) => (prev ? { ...prev, opacity: next } : prev));
                            }}
                            onCommit={(next) => persistPatch({ opacity: next })}
                        />
                    </div>

                    <div
                        className="flex h-9 items-center justify-between gap-2 border-t px-3"
                        style={{ borderColor: "var(--settings-border)" }}
                    >
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Monitor
                        </span>
                        <button
                            type="button"
                            disabled={monitors.length <= 1}
                            onClick={handleCycleMonitor}
                            title={
                                monitors.length > 1
                                    ? "Clique para alternar entre os monitores"
                                    : (currentMonitor?.label ?? "Monitor principal")
                            }
                            className="h-6.5 max-w-44 truncate rounded-[6px] px-2.5 text-[11px] font-medium transition-[background-color,transform] outline-none enabled:cursor-pointer enabled:hover:bg-(--settings-control-hover) enabled:active:scale-[0.96] disabled:opacity-75"
                            style={{
                                background: "var(--settings-control)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-micro)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            {monitorShortLabel}
                        </button>
                    </div>
                </div>
            </section>

            <section aria-label="Sistema" className="flex flex-col gap-1.5">
                <h3 className="px-1 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    Sistema
                </h3>

                <div
                    className="flex flex-col rounded-[10px]"
                    style={{
                        background: "var(--settings-card)",
                        border: "1px solid var(--settings-border)",
                    }}
                >
                    <div className="flex h-9 items-center justify-between gap-2 px-3">
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Manter visível em tela cheia
                        </span>
                        <GlassSwitch
                            checked={keepVisibleFullscreen}
                            onChange={(keepVisible) => persistPatch({ autoHideFullscreen: !keepVisible })}
                            label="Manter visível em tela cheia"
                        />
                    </div>

                    <div
                        className="flex h-9 items-center justify-between gap-2 border-t px-3"
                        style={{ borderColor: "var(--settings-border)" }}
                    >
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Iniciar com o Windows
                        </span>
                        <GlassSwitch
                            checked={settings.autostart}
                            onChange={(autostart) => persistPatch({ autostart })}
                            label="Iniciar com o Windows"
                        />
                    </div>

                    <div
                        className="flex min-h-9 flex-col justify-center gap-1 border-t px-3 py-1.5"
                        style={{ borderColor: "var(--settings-border)" }}
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                                Atalho global
                            </span>
                            <ShortcutRecorder
                                status={shortcutStatus}
                                onStatusChange={(next) => {
                                    setShortcutStatus(next);
                                    setSettings((prev) => (prev ? { ...prev, globalShortcut: next.configured } : prev));
                                }}
                                onFeedback={setShortcutFeedback}
                            />
                        </div>
                        {shortcutFeedback && (
                            <p className="text-[11px] leading-snug" style={{ color: "var(--ink-secondary)" }}>
                                {shortcutFeedback}
                            </p>
                        )}
                    </div>
                </div>
            </section>
        </div>
    );
}
