import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";
import { usePillsStore } from "../../../stores/usePillsStore";
import type { AnchorPosition } from "../../../types";
import type { ShortcutStatus } from "../../../utils/shortcuts";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { Slider } from "../../ui/Slider";
import { SurfaceCard } from "../../ui/SurfaceCard";
import { Switch } from "../../ui/Switch";
import { ShortcutRecorder } from "./ShortcutRecorder";

interface AppSettings {
    theme: "smoked" | "crystal" | "system";
    monitorIndex: number;
    topMargin: number;
    autoHideFullscreen: boolean;
    autostart: boolean;
    globalShortcut: string;
    anchor: AnchorPosition;
    opacity: number;
    hideFromCapture: boolean;
}

interface MonitorInfo {
    index: number;
    label: string;
    width: number;
    height: number;
    isPrimary: boolean;
}

const THEME_OPTIONS: readonly { id: AppSettings["theme"]; label: string }[] = [
    { id: "smoked", label: "Preto" },
    { id: "crystal", label: "Claro" },
    { id: "system", label: "Sistema" },
];

const MIN_OPACITY = 0.45;
const MAX_OPACITY = 1.0;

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
            <div
                data-layer="body"
                className="flex h-full w-full flex-col gap-3"
                aria-busy="true"
                aria-label="Preferências"
            >
                <div className="flex flex-col gap-1.5">
                    <div className="h-3 w-14 rounded-full" style={{ background: "var(--surface-control)" }} />
                    <SurfaceCard className="h-[120px] w-full" />
                </div>
                <div className="flex flex-col gap-1.5">
                    <div className="h-3 w-14 rounded-full" style={{ background: "var(--surface-control)" }} />
                    <SurfaceCard className="h-[160px] w-full" />
                </div>
            </div>
        );
    }

    const keepVisibleFullscreen = !settings.autoHideFullscreen;
    const opacityVal = Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, settings.opacity ?? 1));
    const opacityPct = Math.round(opacityVal * 100);

    return (
        <div
            data-layer="body"
            className="shelf-scroll flex h-full w-full flex-col gap-3 overflow-y-auto pr-0.5"
            data-no-window-drag
        >
            <section aria-label="Interface" className="flex flex-col gap-1.5">
                <h3 className="px-1 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    Interface
                </h3>

                <SurfaceCard className="flex flex-col">
                    <div className="flex h-10 items-center justify-between gap-2 px-3.5">
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Tema
                        </span>
                        <SegmentedControl
                            options={THEME_OPTIONS}
                            value={settings.theme}
                            onChange={(theme) => persistPatch({ theme })}
                            ariaLabel="Tema da interface"
                            className="w-[172px]"
                        />
                    </div>

                    <div
                        className="flex h-10 items-center justify-between gap-2 border-t px-3.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                    >
                        <span className="text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Opacidade
                        </span>
                        <Slider
                            variant="bar"
                            value={opacityVal}
                            min={MIN_OPACITY}
                            max={MAX_OPACITY}
                            step={0.05}
                            ariaLabel="Opacidade do notch"
                            ariaValueText={`${opacityPct}%`}
                            displayLabel={`${opacityPct}%`}
                            className="w-[172px]"
                            onChange={(raw) => {
                                const next = Math.round(raw * 100) / 100;
                                usePillsStore.getState().setOpacity(next);
                                setSettings((prev) => (prev ? { ...prev, opacity: next } : prev));
                            }}
                            onCommit={(raw) => {
                                const next = Math.round(raw * 100) / 100;
                                persistPatch({ opacity: next });
                            }}
                        />
                    </div>

                    <div
                        className="flex h-10 items-center justify-between gap-2 border-t px-3.5"
                        style={{ borderColor: "var(--border-subtle)" }}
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
                            className="flex h-7 w-[172px] shrink-0 items-center justify-center truncate rounded-[8px] px-2.5 text-[11px] font-medium transition-[background-color,transform] outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-control-hover) enabled:active:scale-[0.96] disabled:opacity-75"
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                                color: "var(--ink-primary)",
                                transitionDuration: "var(--dur-micro)",
                                transitionTimingFunction: "var(--ease-snap)",
                            }}
                        >
                            <span className="truncate">{monitorShortLabel}</span>
                        </button>
                    </div>
                </SurfaceCard>
            </section>

            <section aria-label="Sistema" className="flex flex-col gap-1.5">
                <h3 className="px-1 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    Sistema
                </h3>

                <SurfaceCard className="flex flex-col">
                    <div className="flex h-10 items-center justify-between gap-2 px-3.5">
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Visível em tela cheia
                        </span>
                        <Switch
                            checked={keepVisibleFullscreen}
                            onChange={(v) => persistPatch({ autoHideFullscreen: !v })}
                            ariaLabel="Manter visível em tela cheia"
                        />
                    </div>

                    <div
                        className="flex h-10 items-center justify-between gap-2 border-t px-3.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                    >
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Ocultar em capturas
                        </span>
                        <Switch
                            checked={settings.hideFromCapture}
                            onChange={(v) => persistPatch({ hideFromCapture: v })}
                            ariaLabel="Ocultar em capturas de tela e gravações"
                        />
                    </div>

                    <div
                        className="flex h-10 items-center justify-between gap-2 border-t px-3.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                    >
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Iniciar com o Windows
                        </span>
                        <Switch
                            checked={settings.autostart}
                            onChange={(v) => persistPatch({ autostart: v })}
                            ariaLabel="Iniciar com o Windows"
                        />
                    </div>

                    <div
                        className="flex min-h-10 flex-col justify-center gap-1 border-t px-3.5 py-1.5"
                        style={{ borderColor: "var(--border-subtle)" }}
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
                            <p className="text-[11px] leading-snug" style={{ color: "var(--accent-destructive)" }}>
                                {shortcutFeedback}
                            </p>
                        )}
                    </div>
                </SurfaceCard>
            </section>
        </div>
    );
}
