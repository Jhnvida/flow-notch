import { invoke } from "@tauri-apps/api/core";
import { Power } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
}

interface MonitorInfo {
    index: number;
    label: string;
    width: number;
    height: number;
    isPrimary: boolean;
}

const THEME_OPTIONS: { id: AppSettings["theme"]; label: string }[] = [
    { id: "smoked", label: "Escuro" },
    { id: "crystal", label: "Claro" },
    { id: "system", label: "Sistema" },
];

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
            className="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-[background-color,border-color] duration-150 outline-none active:scale-[0.96]"
            style={{
                background: checked ? "var(--btn-primary-bg)" : "var(--surface-subtle)",
                border: `1px solid ${checked ? "transparent" : "var(--rim-base)"}`,
            }}
        >
            <span
                aria-hidden="true"
                className="block h-3.5 w-3.5 rounded-full transition-transform duration-150 ease-out"
                style={{
                    background: checked ? "var(--btn-primary-fg)" : "var(--ink-secondary)",
                    transform: checked ? "translateX(15px)" : "translateX(0px)",
                    willChange: "transform",
                }}
            />
        </button>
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

    const currentMonitor =
        monitors.find((m) => m.index === settings?.monitorIndex) ?? monitors[0] ?? null;

    const monitorShortLabel = currentMonitor
        ? `Monitor ${currentMonitor.index + 1}${currentMonitor.isPrimary ? " (Principal)" : ""}`
        : "Principal";

    if (!settings) {
        return (
            <div data-layer="body" className="flex h-full w-full items-center justify-center">
                <span className="text-[12px]" style={{ color: "var(--ink-tertiary)" }}>
                    Carregando preferências…
                </span>
            </div>
        );
    }

    const keepVisibleFullscreen = !settings.autoHideFullscreen;

    return (
        <div className="flex h-full w-full flex-col justify-between" data-no-window-drag>
            <div data-layer="body" className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
                <div className="flex h-7 items-center justify-between gap-2">
                    <span className="text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                        Tema
                    </span>
                    <div
                        className="inline-flex h-6.5 items-center rounded-[7px] p-0.5"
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
                                    onClick={() => persistPatch({ theme: opt.id })}
                                    className="h-5 cursor-pointer rounded-[5px] px-2 text-[11px] leading-none font-medium transition-[background-color,color] duration-120 outline-none"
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

                <div className="flex h-7 items-center justify-between gap-2">
                    <span className="text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                        Monitor
                    </span>
                    <button
                        type="button"
                        disabled={monitors.length <= 1}
                        onClick={handleCycleMonitor}
                        title={
                            monitors.length > 1
                                ? "Clique para alternar entre os monitores"
                                : currentMonitor?.label ?? "Monitor principal"
                        }
                        className="h-6.5 max-w-44 truncate rounded-[7px] px-2.5 text-[11px] font-medium transition-[background-color,transform] duration-120 outline-none enabled:cursor-pointer enabled:hover:bg-(--surface-hover) enabled:active:scale-[0.97] disabled:opacity-75"
                        style={{
                            background: "var(--surface-subtle)",
                            border: "1px solid var(--rim-base)",
                            color: "var(--ink-primary)",
                        }}
                    >
                        {monitorShortLabel}
                    </button>
                </div>

                <div className="flex h-7 items-center justify-between gap-3">
                    <span className="text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                        Margem da borda
                    </span>
                    <div className="flex items-center gap-2">
                        <input
                            type="range"
                            min={0}
                            max={24}
                            step={1}
                            value={Math.round(settings.topMargin)}
                            aria-label="Margem da borda em pixels"
                            onChange={(e) => persistPatch({ topMargin: Number(e.target.value) })}
                            className="h-1 w-24 cursor-pointer accent-(--ink-primary)"
                        />
                        <span
                            className="w-7 text-right tabular-nums text-[11px]"
                            style={{ color: "var(--ink-secondary)" }}
                        >
                            {Math.round(settings.topMargin)}px
                        </span>
                    </div>
                </div>

                <div className="flex h-7 items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                            Manter visível em tela cheia
                        </span>
                    </div>
                    <GlassSwitch
                        checked={keepVisibleFullscreen}
                        onChange={(keepVisible) => persistPatch({ autoHideFullscreen: !keepVisible })}
                        label="Manter visível em tela cheia"
                    />
                </div>

                <div className="flex h-7 items-center justify-between gap-2">
                    <span className="text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                        Iniciar com o Windows
                    </span>
                    <GlassSwitch
                        checked={settings.autostart}
                        onChange={(autostart) => persistPatch({ autostart })}
                        label="Iniciar com o Windows"
                    />
                </div>

                <div className="flex min-h-7 flex-col justify-center gap-1">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium" style={{ color: "var(--ink-primary)" }}>
                            Atalho global
                        </span>
                        <ShortcutRecorder
                            status={shortcutStatus}
                            onStatusChange={(next) => {
                                setShortcutStatus(next);
                                setSettings((prev) =>
                                    prev ? { ...prev, globalShortcut: next.configured } : prev,
                                );
                            }}
                            onFeedback={setShortcutFeedback}
                        />
                    </div>
                    {shortcutFeedback && (
                        <p className="text-[10.5px] leading-snug" style={{ color: "var(--ink-secondary)" }}>
                            {shortcutFeedback}
                        </p>
                    )}
                </div>
            </div>

            <div
                data-layer="footer"
                className="mt-2 flex h-6.5 shrink-0 items-center justify-between border-t pt-1.5"
                style={{ borderColor: "var(--rim-subtle)" }}
            >
                <span className="text-[10.5px] font-medium" style={{ color: "var(--ink-tertiary)" }}>
                    FlowNotch v1.0.0
                </span>

                <button
                    type="button"
                    onClick={() => void invoke("app_quit").catch(() => {})}
                    className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-[6px] px-2 text-[11px] font-medium transition-[background-color,color,transform] duration-120 outline-none hover:bg-(--surface-hover) active:scale-[0.96]"
                    style={{ color: "var(--ink-secondary)" }}
                >
                    <Power size={11.5} strokeWidth={1.9} />
                    <span>Encerrar FlowNotch</span>
                </button>
            </div>
        </div>
    );
}
