import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
    ChevronLeft,
    ChevronRight,
    Monitor,
    Moon,
    Power,
    SlidersHorizontal,
    Sun,
    TvMinimalPlay,
    X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DEFAULT_GLOBAL_SHORTCUT, type ShortcutStatus } from "../../utils/shortcuts";
import { ShortcutRecorder } from "./ShortcutRecorder";

interface AppSettings {
    theme: "smoked" | "crystal" | "system";
    monitorIndex: number;
    topMargin: number;
    autoHideFullscreen: boolean;
    autostart: boolean;
    globalShortcut: string;
}

interface MonitorInfo {
    index: number;
    label: string;
    width: number;
    height: number;
    isPrimary: boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
    theme: "smoked",
    monitorIndex: 0,
    topMargin: 6,
    autoHideFullscreen: true,
    autostart: false,
    globalShortcut: "Alt+Shift+N",
};

const THEME_OPTIONS: {
    id: AppSettings["theme"];
    label: string;
}[] = [
    { id: "smoked", label: "Escuro" },
    { id: "crystal", label: "Claro" },
    { id: "system", label: "Sistema" },
];

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={() => onChange(!checked)}
            className="relative inline-flex h-5.5 w-9.5 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-150 outline-none"
            style={{
                background: checked ? "var(--btn-primary-bg)" : "var(--surface-elevated)",
                border: "1px solid var(--rim-base)",
            }}
        >
            <span
                className="block h-4 w-4 rounded-full transition-transform duration-150"
                style={{
                    background: checked ? "var(--btn-primary-fg)" : "var(--ink-secondary)",
                    transform: checked ? "translateX(16px)" : "translateX(0px)",
                }}
            />
        </button>
    );
}

function MarginSlider({
    value,
    min = 0,
    max = 32,
    onChange,
}: {
    value: number;
    min?: number;
    max?: number;
    onChange: (next: number) => void;
}) {
    const trackRef = useRef<HTMLDivElement>(null);
    const draggingRef = useRef(false);

    const computeValue = (clientX: number) => {
        const el = trackRef.current;
        if (!el) return value;
        const rect = el.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        return Math.round(min + ratio * (max - min));
    };

    const pct = ((value - min) / (max - min)) * 100;

    return (
        <div
            ref={trackRef}
            role="slider"
            aria-label="Margem superior"
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={value}
            onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                draggingRef.current = true;
                onChange(computeValue(e.clientX));
            }}
            onPointerMove={(e) => {
                if (!draggingRef.current) return;
                onChange(computeValue(e.clientX));
            }}
            onPointerUp={() => {
                draggingRef.current = false;
            }}
            className="relative flex h-5 w-full cursor-pointer items-center"
        >
            <div className="relative h-1 w-full rounded-full" style={{ background: "var(--surface-elevated)" }}>
                <div
                    className="h-full rounded-full"
                    style={{
                        width: `${pct}%`,
                        background: "var(--ink-primary)",
                    }}
                />
            </div>
            <span
                className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-sm"
                style={{
                    left: `${pct}%`,
                    background: "var(--btn-primary-bg)",
                    border: "1px solid var(--rim-top)",
                }}
            />
        </div>
    );
}

export function SettingsWindow() {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
    const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
    const [effectiveTheme, setEffectiveTheme] = useState<"smoked" | "crystal">("smoked");
    const [shortcutStatus, setShortcutStatus] = useState<ShortcutStatus>({
        configured: DEFAULT_GLOBAL_SHORTCUT,
        registered: true,
        suspended: false,
        error: null,
        conflict: false,
    });
    const isRecordingShortcutRef = useRef(false);

    useEffect(() => {
        let cancelled = false;
        let unlistenSettings: (() => void) | undefined;
        let unlistenTheme: (() => void) | undefined;
        let unlistenShortcut: (() => void) | undefined;

        invoke<AppSettings>("settings_get")
            .then((loaded) => {
                if (!cancelled) setSettings(loaded);
            })
            .catch(() => {});

        invoke<ShortcutStatus>("shortcut_get_status")
            .then((status) => {
                if (!cancelled) setShortcutStatus(status);
            })
            .catch(() => {});

        invoke<string>("settings_get_effective_theme")
            .then((t) => {
                if (cancelled) return;
                const resolved = t === "crystal" ? "crystal" : "smoked";
                setEffectiveTheme(resolved);
                document.documentElement.setAttribute("data-theme", resolved);
            })
            .catch(() => {});

        invoke<MonitorInfo[]>("settings_list_monitors")
            .then((list) => {
                if (!cancelled) setMonitors(list);
            })
            .catch(() => {});

        listen<AppSettings>("settings://changed", (event) => {
            setSettings(event.payload);
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenSettings = fn;
                }
            })
            .catch(() => {});

        listen<string>("settings://theme-changed", (event) => {
            const resolved = event.payload === "crystal" ? "crystal" : "smoked";
            setEffectiveTheme(resolved);
            document.documentElement.setAttribute("data-theme", resolved);
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenTheme = fn;
                }
            })
            .catch(() => {});

        listen<ShortcutStatus>("shortcut://status-changed", (event) => {
            setShortcutStatus(event.payload);
        })
            .then((fn) => {
                if (cancelled) {
                    fn();
                } else {
                    unlistenShortcut = fn;
                }
            })
            .catch(() => {});

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && !isRecordingShortcutRef.current) {
                void getCurrentWebviewWindow().close();
            }
        };
        window.addEventListener("keydown", onKeyDown);

        return () => {
            cancelled = true;
            unlistenSettings?.();
            unlistenTheme?.();
            unlistenShortcut?.();
            window.removeEventListener("keydown", onKeyDown);
        };
    }, []);

    const update = (patch: Partial<AppSettings>) => {
        const next = { ...settings, ...patch };
        setSettings(next);
        invoke<AppSettings>("settings_update", { newSettings: next }).catch(() => {});
    };

    const handleClose = () => {
        void getCurrentWebviewWindow().close();
    };

    const currentMonitor = monitors.find((m) => m.index === settings.monitorIndex) ?? monitors[0];

    const cycleMonitor = (dir: -1 | 1) => {
        if (monitors.length <= 1) return;
        const pos = monitors.findIndex((m) => m.index === settings.monitorIndex);
        const nextIdx = ((pos === -1 ? 0 : pos) + dir + monitors.length) % monitors.length;
        update({ monitorIndex: monitors[nextIdx].index });
    };

    return (
        <div className="flex h-full w-full items-center justify-center p-6">
            <div
                className="liquid-glass-panel flex h-full w-full flex-col justify-between rounded-[20px] p-5"
                style={{ color: "var(--ink-primary)" }}
            >
                <div
                    data-tauri-drag-region
                    className="flex cursor-grab items-center justify-between gap-3 pb-4 active:cursor-grabbing"
                >
                    <div data-tauri-drag-region>
                        <h1
                            data-tauri-drag-region
                            className="text-[15px] leading-none font-semibold tracking-[-0.015em]"
                        >
                            Configurações
                        </h1>
                        <p
                            data-tauri-drag-region
                            className="mt-1.5 text-[11px] leading-none"
                            style={{ color: "var(--ink-tertiary)" }}
                        >
                            FlowNotch · Preferências da ilha
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={handleClose}
                        aria-label="Fechar configurações"
                        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-[background-color,transform] duration-150 outline-none hover:bg-(--surface-hover) active:scale-95"
                        style={{
                            background: "var(--surface-elevated)",
                            color: "var(--ink-secondary)",
                        }}
                    >
                        <X size={13} strokeWidth={1.8} />
                    </button>
                </div>

                <div className="flex flex-1 flex-col justify-center gap-3.5">
                    <section
                        className="rounded-xl px-4 py-3.5"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-base)",
                        }}
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                {effectiveTheme === "crystal" ? (
                                    <Sun size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                ) : (
                                    <Moon size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                )}
                                <span className="text-[12px] font-medium">Tema</span>
                            </div>

                            <div
                                role="group"
                                aria-label="Tema do vidro"
                                className="inline-flex h-7 items-center rounded-full p-0.75"
                                style={{
                                    background: "var(--surface-subtle)",
                                    border: "1px solid var(--rim-base)",
                                }}
                            >
                                {THEME_OPTIONS.map((opt) => {
                                    const active = settings.theme === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => update({ theme: opt.id })}
                                            className="flex h-5 cursor-pointer items-center rounded-full px-2.5 text-[11px] leading-none font-medium transition-colors duration-150 outline-none"
                                            style={{
                                                background: active ? "var(--surface-elevated)" : "transparent",
                                                color: active ? "var(--ink-primary)" : "var(--ink-secondary)",
                                            }}
                                        >
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="my-3 h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <Monitor size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <span className="text-[12px] font-medium">Monitor</span>
                            </div>

                            <div className="flex items-center gap-1.5">
                                {monitors.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => cycleMonitor(-1)}
                                        aria-label="Monitor anterior"
                                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-(--surface-hover)"
                                        style={{ color: "var(--ink-secondary)" }}
                                    >
                                        <ChevronLeft size={13} strokeWidth={1.7} />
                                    </button>
                                )}

                                <span
                                    className="max-w-[170px] truncate rounded-full px-2.5 py-1 text-[11px] leading-none font-medium"
                                    style={{
                                        background: "var(--surface-elevated)",
                                        color: "var(--ink-primary)",
                                    }}
                                >
                                    {currentMonitor
                                        ? `Monitor ${currentMonitor.index + 1} · ${currentMonitor.width}×${currentMonitor.height}`
                                        : "Principal"}
                                </span>

                                {monitors.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => cycleMonitor(1)}
                                        aria-label="Próximo monitor"
                                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-(--surface-hover)"
                                        style={{ color: "var(--ink-secondary)" }}
                                    >
                                        <ChevronRight size={13} strokeWidth={1.7} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="my-3 h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <SlidersHorizontal
                                        size={14}
                                        strokeWidth={1.6}
                                        style={{ color: "var(--ink-secondary)" }}
                                    />
                                    <span className="text-[12px] font-medium">Margem superior</span>
                                </div>
                                <span className="tabular-nums text-[11px]" style={{ color: "var(--ink-tertiary)" }}>
                                    {Math.round(settings.topMargin)} px
                                </span>
                            </div>

                            <MarginSlider
                                value={Math.round(settings.topMargin)}
                                onChange={(val) => update({ topMargin: val })}
                            />
                        </div>
                    </section>

                    <section
                        className="rounded-xl px-4 py-3.5"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-base)",
                        }}
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <TvMinimalPlay size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <div>
                                    <p className="text-[12px] leading-tight font-medium">Ocultar em tela cheia</p>
                                    <p
                                        className="mt-0.5 text-[11px] leading-tight"
                                        style={{ color: "var(--ink-tertiary)" }}
                                    >
                                        Some em jogos e vídeos em tela cheia
                                    </p>
                                </div>
                            </div>
                            <Switch
                                checked={settings.autoHideFullscreen}
                                onChange={(val) => update({ autoHideFullscreen: val })}
                                label="Ocultar em tela cheia"
                            />
                        </div>

                        <div className="my-3 h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <Power size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <div>
                                    <p className="text-[12px] leading-tight font-medium">Iniciar com o Windows</p>
                                    <p
                                        className="mt-0.5 text-[11px] leading-tight"
                                        style={{ color: "var(--ink-tertiary)" }}
                                    >
                                        Abre em segundo plano ao ligar o PC
                                    </p>
                                </div>
                            </div>
                            <Switch
                                checked={settings.autostart}
                                onChange={(val) => update({ autostart: val })}
                                label="Iniciar com o Windows"
                            />
                        </div>

                        <div className="my-3 h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <ShortcutRecorder
                            status={shortcutStatus}
                            onStatusChange={(next) => {
                                setShortcutStatus(next);
                                setSettings((prev) => ({ ...prev, globalShortcut: next.configured }));
                            }}
                            onRecordingChange={(rec) => {
                                isRecordingShortcutRef.current = rec;
                            }}
                        />
                    </section>
                </div>

                <div className="pt-4 text-center">
                    <p className="text-[11px] leading-none" style={{ color: "var(--ink-tertiary)" }}>
                        Alterações salvas automaticamente
                    </p>
                </div>
            </div>
        </div>
    );
}
