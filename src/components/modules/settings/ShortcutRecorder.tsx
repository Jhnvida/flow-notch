import { invoke } from "@tauri-apps/api/core";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePillsStore } from "../../../stores/usePillsStore";
import {
    captureKeyboardEvent,
    DEFAULT_GLOBAL_SHORTCUT,
    formatKeycapLabel,
    formatShortcutParts,
    type ShortcutStatus,
} from "../../../utils/shortcuts";

interface ShortcutRecorderProps {
    status: ShortcutStatus | null;
    onStatusChange: (status: ShortcutStatus) => void;
    onFeedback?: (message: string | null) => void;
}

export function ShortcutRecorder({ status, onStatusChange, onFeedback }: ShortcutRecorderProps) {
    const [recording, setRecording] = useState(false);
    const [heldModifiers, setHeldModifiers] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const recordingRef = useRef(false);

    const stopCapture = useCallback(
        async (resumeShortcut: boolean) => {
            if (!recordingRef.current) return;
            recordingRef.current = false;
            setRecording(false);
            setHeldModifiers([]);
            usePillsStore.getState().setRecordingShortcut(false);

            await invoke("window_set_keyboard_capture", { enabled: false }).catch(() => {});
            if (resumeShortcut) {
                const resumed = await invoke<ShortcutStatus>("shortcut_resume").catch(() => null);
                if (resumed) onStatusChange(resumed);
            }
        },
        [onStatusChange],
    );

    const startCapture = async () => {
        if (busy || recordingRef.current) return;
        onFeedback?.(null);
        recordingRef.current = true;
        setRecording(true);
        setHeldModifiers([]);
        usePillsStore.getState().setRecordingShortcut(true);

        await invoke("shortcut_suspend").catch(() => {});
        await invoke("window_set_keyboard_capture", { enabled: true }).catch(() => {});
    };

    const handleReset = async () => {
        if (busy) return;
        if (recordingRef.current) {
            await stopCapture(false);
        }
        setBusy(true);
        onFeedback?.(null);
        try {
            const next = await invoke<ShortcutStatus>("shortcut_reset");
            onStatusChange(next);
            if (next.error) {
                onFeedback?.(next.error);
            }
        } catch (err) {
            onFeedback?.(typeof err === "string" ? err : "Falha ao restaurar atalho padrão.");
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        if (!recording) return;

        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();

            const result = captureKeyboardEvent(e);
            if (result.kind === "cancel") {
                onFeedback?.(null);
                void stopCapture(true);
                return;
            }

            if (result.kind === "modifiers_only") {
                setHeldModifiers(result.modifiers);
                return;
            }

            if (result.kind === "unsupported") {
                setHeldModifiers(result.modifiers);
                onFeedback?.(result.error ?? "Combinação não suportada.");
                return;
            }

            if (result.kind === "ready" && result.shortcut) {
                const candidate = result.shortcut;
                setBusy(true);
                onFeedback?.(null);
                void (async () => {
                    try {
                        const updated = await invoke<ShortcutStatus>("shortcut_update", {
                            shortcut: candidate,
                        });
                        onStatusChange(updated);
                        if (updated.error) {
                            onFeedback?.(updated.error);
                        }
                        await stopCapture(false);
                    } catch (err) {
                        onFeedback?.(typeof err === "string" ? err : "Não foi possível registrar o atalho.");
                    } finally {
                        setBusy(false);
                    }
                })();
            }
        };

        const onKeyUp = () => {
            if (recordingRef.current) {
                setHeldModifiers([]);
            }
        };

        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("keyup", onKeyUp, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("keyup", onKeyUp, true);
        };
    }, [recording, onFeedback, onStatusChange, stopCapture]);

    useEffect(() => {
        return () => {
            if (recordingRef.current) {
                recordingRef.current = false;
                usePillsStore.getState().setRecordingShortcut(false);
                void invoke("window_set_keyboard_capture", { enabled: false }).catch(() => {});
                void invoke("shortcut_resume").catch(() => {});
            }
        };
    }, []);

    const configured = status?.configured ?? DEFAULT_GLOBAL_SHORTCUT;
    const isCustom = configured !== DEFAULT_GLOBAL_SHORTCUT;
    const tokens = recording ? (heldModifiers.length > 0 ? heldModifiers : []) : formatShortcutParts(configured);

    return (
        <div className="flex w-[172px] shrink-0 items-center gap-1" data-no-window-drag>
            <button
                type="button"
                disabled={busy}
                onClick={() => (recording ? void stopCapture(true) : void startCapture())}
                title={
                    recording
                        ? "Pressione a combinação desejada ou Esc para cancelar"
                        : "Clique para alterar o atalho global"
                }
                className="flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-[8px] px-2 text-[11px] font-medium transition-[background-color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.96] disabled:opacity-50"
                style={{
                    background: recording ? "var(--surface-control-active)" : "var(--surface-control)",
                    border: "1px solid var(--border-subtle)",
                    color: "var(--ink-primary)",
                    transitionDuration: "var(--dur-micro)",
                    transitionTimingFunction: "var(--ease-snap)",
                }}
            >
                {recording && tokens.length === 0 ? (
                    <span
                        className="inline-flex items-center gap-1.5 text-[11px]"
                        style={{ color: "var(--ink-secondary)" }}
                    >
                        <span
                            aria-hidden="true"
                            className="recording-dot h-1.5 w-1.5 rounded-full"
                            style={{ background: "var(--ink-primary)" }}
                        />
                        Pressione… (Esc)
                    </span>
                ) : (
                    tokens.map((tok, i) => (
                        <span key={`${tok}-${i}`} className="inline-flex items-center gap-1">
                            {i > 0 && (
                                <span className="text-[10px]" style={{ color: "var(--ink-tertiary)" }}>
                                    +
                                </span>
                            )}
                            <kbd
                                className="font-mono-keycap rounded-[4px] px-1.5 py-0.5 text-[10.5px] leading-none font-medium"
                                style={{
                                    background: "var(--surface-control-active)",
                                    border: "1px solid var(--border-subtle)",
                                    color: "var(--ink-primary)",
                                }}
                            >
                                {formatKeycapLabel(tok)}
                            </kbd>
                        </span>
                    ))
                )}
            </button>

            {isCustom && !recording && (
                <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReset()}
                    title={`Restaurar padrão (${DEFAULT_GLOBAL_SHORTCUT})`}
                    aria-label="Restaurar atalho padrão"
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] transition-[background-color,color,transform] outline-none hover:bg-(--surface-control-hover) active:scale-[0.93] disabled:opacity-40"
                    style={{
                        background: "var(--surface-control)",
                        border: "1px solid var(--border-subtle)",
                        color: "var(--ink-secondary)",
                        transitionDuration: "var(--dur-micro)",
                        transitionTimingFunction: "var(--ease-snap)",
                    }}
                >
                    <RotateCcw size={12} strokeWidth={1.8} />
                </button>
            )}
        </div>
    );
}
