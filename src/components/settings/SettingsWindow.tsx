import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Keyboard, Monitor, Moon, Power, SlidersHorizontal, Sun, TvMinimalPlay, X } from "lucide-react";
import { useEffect, useState } from "react";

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

export function SettingsWindow() {
    const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
    const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
    const [effectiveTheme, setEffectiveTheme] = useState<"smoked" | "crystal">("smoked");

    useEffect(() => {
        let unlistenSettings: (() => void) | undefined;
        let unlistenTheme: (() => void) | undefined;

        invoke<AppSettings>("settings_get")
            .then((loaded) => setSettings(loaded))
            .catch(() => {});

        invoke<string>("settings_get_effective_theme")
            .then((t) => {
                const resolved = t === "crystal" ? "crystal" : "smoked";
                setEffectiveTheme(resolved);
                document.documentElement.setAttribute("data-theme", resolved);
            })
            .catch(() => {});

        invoke<MonitorInfo[]>("settings_list_monitors")
            .then((list) => setMonitors(list))
            .catch(() => {});

        listen<AppSettings>("settings://changed", (event) => {
            setSettings(event.payload);
        })
            .then((fn) => {
                unlistenSettings = fn;
            })
            .catch(() => {});

        listen<string>("settings://theme-changed", (event) => {
            const resolved = event.payload === "crystal" ? "crystal" : "smoked";
            setEffectiveTheme(resolved);
            document.documentElement.setAttribute("data-theme", resolved);
        })
            .then((fn) => {
                unlistenTheme = fn;
            })
            .catch(() => {});

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                void getCurrentWebviewWindow().close();
            }
        };
        window.addEventListener("keydown", onKeyDown);

        return () => {
            unlistenSettings?.();
            unlistenTheme?.();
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

    const optionBg = effectiveTheme === "crystal" ? "#f4f5f8" : "#14151a";

    return (
        <div className="flex h-full w-full items-center justify-center p-2">
            <div
                className="liquid-glass flex h-full w-full flex-col justify-between rounded-[20px] p-5"
                style={{ color: "var(--ink-primary)" }}
            >
                <div className="space-y-4">
                    <div
                        data-tauri-drag-region
                        className="flex cursor-grab items-start justify-between gap-3 active:cursor-grabbing"
                    >
                        <div data-tauri-drag-region>
                            <h1
                                data-tauri-drag-region
                                className="text-[15px] leading-tight font-semibold tracking-[-0.015em]"
                            >
                                Configurações
                            </h1>
                            <p
                                data-tauri-drag-region
                                className="mt-1 text-[12px]"
                                style={{ color: "var(--ink-secondary)" }}
                            >
                                Aparência, posicionamento e comportamento da ilha.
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

                    <section
                        className="space-y-3 rounded-xl p-3.5"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-base)",
                        }}
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                {effectiveTheme === "crystal" ? (
                                    <Sun size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                ) : (
                                    <Moon size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                )}
                                <span className="text-[12px] font-medium">Tema do vidro</span>
                            </div>

                            <div
                                role="group"
                                aria-label="Tema do vidro"
                                className="inline-flex h-7.5 items-center rounded-full p-0.75"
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
                                            className="flex h-5.5 cursor-pointer items-center rounded-full px-2.5 text-[11px] leading-none font-medium transition-colors duration-150 outline-none"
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

                        <div className="h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Monitor size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <span className="text-[12px] font-medium">Monitor</span>
                            </div>

                            <select
                                aria-label="Monitor"
                                value={settings.monitorIndex}
                                onChange={(e) => update({ monitorIndex: Number(e.target.value) })}
                                className="h-7.5 max-w-[215px] cursor-pointer rounded-lg px-2.5 text-[12px] outline-none"
                                style={{
                                    background: "var(--surface-elevated)",
                                    color: "var(--ink-primary)",
                                    border: "1px solid var(--rim-base)",
                                }}
                            >
                                {monitors.length === 0 ? (
                                    <option value={0}>Monitor principal</option>
                                ) : (
                                    monitors.map((m) => (
                                        <option
                                            key={m.index}
                                            value={m.index}
                                            style={{
                                                background: optionBg,
                                                color: "var(--ink-primary)",
                                            }}
                                        >
                                            {m.label}
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>

                        <div className="h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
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

                            <input
                                type="range"
                                min={0}
                                max={32}
                                step={1}
                                value={Math.round(settings.topMargin)}
                                onChange={(e) => update({ topMargin: Number(e.target.value) })}
                                className="w-full cursor-pointer accent-current"
                                style={{ color: "var(--ink-primary)" }}
                            />
                        </div>
                    </section>

                    <section
                        className="space-y-3 rounded-xl p-3.5"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-base)",
                        }}
                    >
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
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

                        <div className="h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Power size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <div>
                                    <p className="text-[12px] leading-tight font-medium">Iniciar com o Windows</p>
                                    <p
                                        className="mt-0.5 text-[11px] leading-tight"
                                        style={{ color: "var(--ink-tertiary)" }}
                                    >
                                        Abre em segundo plano ao ligar o computador
                                    </p>
                                </div>
                            </div>
                            <Switch
                                checked={settings.autostart}
                                onChange={(val) => update({ autostart: val })}
                                label="Iniciar com o Windows"
                            />
                        </div>

                        <div className="h-px w-full" style={{ background: "var(--rim-base)" }} />

                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <Keyboard size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                                <span className="text-[12px] font-medium">Atalho global</span>
                            </div>
                            <kbd
                                className="rounded-[6px] px-2 py-1 text-[11px] leading-none font-medium"
                                style={{
                                    background: "var(--surface-elevated)",
                                    color: "var(--ink-secondary)",
                                    border: "1px solid var(--rim-base)",
                                }}
                            >
                                {settings.globalShortcut}
                            </kbd>
                        </div>
                    </section>
                </div>

                <p className="text-center text-[11px]" style={{ color: "var(--ink-tertiary)" }}>
                    Alterações salvas automaticamente
                </p>
            </div>
        </div>
    );
}
