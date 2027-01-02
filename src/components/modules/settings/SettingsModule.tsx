import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { MIN_OPACITY, usePillsStore } from "../../../stores/usePillsStore";
import type { AnchorPosition } from "../../../types";
import { logIpcError } from "../../../utils/ipc";
import type { ShortcutStatus } from "../../../utils/shortcuts";
import { Button } from "../../ui/Button";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { Slider } from "../../ui/Slider";
import { SurfaceCard } from "../../ui/SurfaceCard";
import { Switch } from "../../ui/Switch";
import { ShortcutRecorder } from "./ShortcutRecorder";

interface AppSettings {
    theme: "smoked" | "crystal" | "system";
    monitorIndex: number;
    autoHideFullscreen: boolean;
    autostart: boolean;
    globalShortcut: string;
    anchor: AnchorPosition;
    opacity: number;
    hideFromCapture: boolean;
    focusSoundEnabled: boolean;
    focusPauseMediaOnDone: boolean;
}

interface MonitorInfo {
    index: number;
    label: string;
    width: number;
    height: number;
    isPrimary: boolean;
}

const THEME_OPTIONS: readonly { id: AppSettings["theme"]; label: string }[] = [
    { id: "smoked", label: "Escuro" },
    { id: "crystal", label: "Claro" },
    { id: "system", label: "Sistema" },
];

const ANCHOR_GRID: readonly (AnchorPosition | null)[] = [
    "top-left",
    "top-center",
    "top-right",
    "center-left",
    null,
    "center-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
];

const ANCHOR_LABELS: Record<AnchorPosition, string> = {
    "top-left": "Superior esquerdo",
    "top-center": "Topo centro",
    "top-right": "Superior direito",
    "center-left": "Lateral esquerda",
    "center-right": "Lateral direita",
    "bottom-left": "Inferior esquerdo",
    "bottom-center": "Base centro",
    "bottom-right": "Inferior direito",
};

const MAX_OPACITY = 1.0;

export function SettingsModule() {
    const [settings, setSettings] = useState<AppSettings | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
    const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus | null>(null);
    const [shortcutFeedback, setShortcutFeedback] = useState<string | null>(null);

    const settingsRef = useRef<AppSettings | null>(null);
    const saveSeqRef = useRef(0);

    const loadAll = useCallback(() => {
        setLoadError(null);
        let cancelled = false;

        Promise.all([
            invoke<AppSettings>("settings_get"),
            invoke<MonitorInfo[]>("settings_list_monitors"),
            invoke<ShortcutStatus>("shortcut_get_status"),
        ])
            .then(([cfg, mons, sc]) => {
                if (cancelled) return;
                settingsRef.current = cfg;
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
            .catch((err) => {
                logIpcError("settings_get", err);
                if (!cancelled) {
                    setLoadError("Não foi possível carregar as preferências.");
                }
            });

        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        const cancelLoad = loadAll();
        let unlistenChanged: (() => void) | undefined;

        listen<AppSettings>("settings://changed", (event) => {
            settingsRef.current = event.payload;
            setSettings(event.payload);
        })
            .then((fn) => {
                unlistenChanged = fn;
            })
            .catch((err) => logIpcError("listen(settings://changed)", err));

        return () => {
            cancelLoad();
            unlistenChanged?.();
        };
    }, [loadAll]);

    const persistPatch = useCallback((patch: Partial<AppSettings>) => {
        const current = settingsRef.current;
        if (!current) return;
        const next: AppSettings = { ...current, ...patch };
        settingsRef.current = next;
        setSettings(next);
        setSaveError(null);

        const seq = ++saveSeqRef.current;
        void invoke<AppSettings>("settings_update", { newSettings: next })
            .then((saved) => {
                if (seq === saveSeqRef.current) {
                    settingsRef.current = saved;
                    setSettings(saved);
                }
            })
            .catch((err) => {
                logIpcError("settings_update", err);
                if (seq === saveSeqRef.current) {
                    setSaveError(typeof err === "string" ? err : "Falha ao salvar preferência.");
                }
            });
    }, []);

    const handleCycleMonitor = () => {
        if (!settings || monitors.length <= 1) return;
        const nextIndex = (settings.monitorIndex + 1) % monitors.length;
        persistPatch({ monitorIndex: nextIndex });
    };

    const currentMonitor = monitors.find((m) => m.index === settings?.monitorIndex) ?? monitors[0] ?? null;

    const monitorShortLabel = currentMonitor
        ? `Monitor ${currentMonitor.index + 1} · ${currentMonitor.width}×${currentMonitor.height}`
        : "Principal";

    if (loadError) {
        return (
            <div
                data-layer="body"
                className="flex h-full w-full flex-col items-center justify-center gap-3 text-center"
            >
                <p role="alert" className="text-[12.5px]" style={{ color: "var(--accent-destructive)" }}>
                    {loadError}
                </p>
                <Button variant="secondary" size="sm" onClick={loadAll}>
                    Tentar novamente
                </Button>
            </div>
        );
    }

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
                    <SurfaceCard className="h-[140px] w-full" />
                </div>
                <div className="flex flex-col gap-1.5">
                    <div className="h-3 w-14 rounded-full" style={{ background: "var(--surface-control)" }} />
                    <SurfaceCard className="h-[160px] w-full" />
                </div>
            </div>
        );
    }

    const keepVisibleFullscreen = !settings.autoHideFullscreen;
    const opacityVal = Math.min(MAX_OPACITY, Math.max(MIN_OPACITY, settings.opacity ?? 0.86));
    const opacityPct = Math.round(opacityVal * 100);

    return (
        <div
            data-layer="body"
            className="shelf-scroll flex h-full w-full flex-col gap-3 overflow-y-auto pr-0.5"
            data-no-window-drag
        >
            {saveError && (
                <p
                    role="alert"
                    aria-live="assertive"
                    className="rounded-[8px] px-2.5 py-1.5 text-[11px]"
                    style={{ background: "var(--accent-destructive-soft)", color: "var(--accent-destructive)" }}
                >
                    {saveError}
                </p>
            )}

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
                            step={0.04}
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
                        <Button
                            variant="secondary"
                            size="sm"
                            disabled={monitors.length <= 1}
                            onClick={handleCycleMonitor}
                            title={
                                monitors.length > 1
                                    ? "Clique para alternar entre os monitores"
                                    : (currentMonitor?.label ?? "Monitor principal")
                            }
                            className="w-[172px] rounded-[8px] px-2.5 text-[11px]"
                        >
                            <span className="truncate">{monitorShortLabel}</span>
                        </Button>
                    </div>

                    <div
                        className="flex items-center justify-between gap-2 border-t px-3.5 py-2"
                        style={{ borderColor: "var(--border-subtle)" }}
                    >
                        <div className="min-w-0">
                            <span className="block text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                                Posição
                            </span>
                            <span className="block text-[10.5px]" style={{ color: "var(--ink-tertiary)" }}>
                                {ANCHOR_LABELS[settings.anchor]}
                            </span>
                        </div>
                        <div
                            role="group"
                            aria-label="Posição de ancoragem na tela"
                            className="grid w-[78px] shrink-0 grid-cols-3 gap-1 rounded-[8px] p-1"
                            style={{
                                background: "var(--surface-control)",
                                border: "1px solid var(--border-subtle)",
                            }}
                        >
                            {ANCHOR_GRID.map((pos, idx) =>
                                pos ? (
                                    <button
                                        key={pos}
                                        type="button"
                                        aria-label={ANCHOR_LABELS[pos]}
                                        aria-pressed={settings.anchor === pos}
                                        title={ANCHOR_LABELS[pos]}
                                        onClick={() => persistPatch({ anchor: pos })}
                                        className="flex h-4 w-full cursor-pointer items-center justify-center rounded-[4px] transition-colors outline-none hover:bg-(--surface-control-hover)"
                                        style={{
                                            background:
                                                settings.anchor === pos ? "var(--btn-primary-bg)" : "transparent",
                                        }}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="h-1.25 w-1.25 rounded-full"
                                            style={{
                                                background:
                                                    settings.anchor === pos
                                                        ? "var(--btn-primary-fg)"
                                                        : "var(--ink-tertiary)",
                                            }}
                                        />
                                    </button>
                                ) : (
                                    <span key={`center-${idx}`} aria-hidden="true" className="h-4 w-full" />
                                ),
                            )}
                        </div>
                    </div>
                </SurfaceCard>
            </section>

            <section aria-label="Foco" className="flex flex-col gap-1.5">
                <h3 className="px-1 text-[11px] leading-none font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    Foco
                </h3>

                <SurfaceCard className="flex flex-col">
                    <div className="flex h-10 items-center justify-between gap-2 px-3.5">
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Alerta sonoro ao concluir
                        </span>
                        <Switch
                            checked={settings.focusSoundEnabled}
                            onChange={(v) => persistPatch({ focusSoundEnabled: v })}
                            ariaLabel="Tocar alerta sonoro ao concluir ciclo de foco"
                        />
                    </div>

                    <div
                        className="flex h-10 items-center justify-between gap-2 border-t px-3.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                    >
                        <span className="truncate text-[13px] font-normal" style={{ color: "var(--ink-primary)" }}>
                            Pausar mídia ao concluir
                        </span>
                        <Switch
                            checked={settings.focusPauseMediaOnDone}
                            onChange={(v) => persistPatch({ focusPauseMediaOnDone: v })}
                            ariaLabel="Pausar reprodução de mídia ao concluir ciclo de foco"
                        />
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
                                    if (settingsRef.current) {
                                        settingsRef.current = {
                                            ...settingsRef.current,
                                            globalShortcut: next.configured,
                                        };
                                    }
                                    setSettings((prev) => (prev ? { ...prev, globalShortcut: next.configured } : prev));
                                }}
                                onFeedback={setShortcutFeedback}
                            />
                        </div>
                        {shortcutFeedback && (
                            <p
                                role="alert"
                                aria-live="assertive"
                                className="text-[11px] leading-snug"
                                style={{ color: "var(--accent-destructive)" }}
                            >
                                {shortcutFeedback}
                            </p>
                        )}
                    </div>
                </SurfaceCard>
            </section>
        </div>
    );
}
