import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, Check, Keyboard, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    captureKeyboardEvent,
    DEFAULT_GLOBAL_SHORTCUT,
    formatKeycapLabel,
    formatShortcutParts,
    type ShortcutStatus,
} from "../../utils/shortcuts";

interface ShortcutRecorderProps {
    status: ShortcutStatus;
    onStatusChange: (next: ShortcutStatus) => void;
    onRecordingChange?: (recording: boolean) => void;
}

export function ShortcutRecorder({ status, onStatusChange, onRecordingChange }: ShortcutRecorderProps) {
    const [recording, setRecording] = useState(false);
    const [heldModifiers, setHeldModifiers] = useState<string[]>([]);
    const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
    const [saving, setSaving] = useState(false);

    const recordingRef = useRef(false);
    const feedbackTimerRef = useRef<number | null>(null);

    const clearFeedbackTimer = useCallback(() => {
        if (feedbackTimerRef.current !== null) {
            window.clearTimeout(feedbackTimerRef.current);
            feedbackTimerRef.current = null;
        }
    }, []);

    const showSuccess = useCallback(
        (message: string) => {
            clearFeedbackTimer();
            setFeedback({ type: "success", message });
            feedbackTimerRef.current = window.setTimeout(() => {
                setFeedback(null);
            }, 2200);
        },
        [clearFeedbackTimer],
    );

    const stopRecording = useCallback(
        async (shouldResume: boolean) => {
            if (!recordingRef.current) return;
            recordingRef.current = false;
            setRecording(false);
            setHeldModifiers([]);
            onRecordingChange?.(false);

            if (shouldResume) {
                try {
                    const resumed = await invoke<ShortcutStatus>("shortcut_resume");
                    onStatusChange(resumed);
                } catch {}
            }
        },
        [onRecordingChange, onStatusChange],
    );

    const startRecording = useCallback(async () => {
        if (saving) return;
        clearFeedbackTimer();
        setFeedback(null);
        recordingRef.current = true;
        setRecording(true);
        setHeldModifiers([]);
        onRecordingChange?.(true);

        try {
            const suspended = await invoke<ShortcutStatus>("shortcut_suspend");
            onStatusChange(suspended);
        } catch {}
    }, [clearFeedbackTimer, onRecordingChange, onStatusChange, saving]);

    const applyShortcut = useCallback(
        async (shortcut: string) => {
            setSaving(true);
            try {
                const updated = await invoke<ShortcutStatus>("shortcut_update", { shortcut });
                recordingRef.current = false;
                setRecording(false);
                setHeldModifiers([]);
                onRecordingChange?.(false);
                onStatusChange(updated);
                showSuccess(`Atalho atualizado para ${updated.configured.replace(/\+/g, " + ")}`);
            } catch (err) {
                const message = typeof err === "string" ? err : "Não foi possível registrar o atalho.";
                setFeedback({ type: "error", message });
                setHeldModifiers([]);
            } finally {
                setSaving(false);
            }
        },
        [onRecordingChange, onStatusChange, showSuccess],
    );

    const handleReset = useCallback(async () => {
        if (saving) return;
        clearFeedbackTimer();
        setFeedback(null);
        setSaving(true);
        try {
            const updated = await invoke<ShortcutStatus>("shortcut_reset");
            recordingRef.current = false;
            setRecording(false);
            setHeldModifiers([]);
            onRecordingChange?.(false);
            onStatusChange(updated);
            showSuccess("Atalho restaurado para o padrão.");
        } catch (err) {
            const message = typeof err === "string" ? err : "Falha ao restaurar o atalho padrão.";
            setFeedback({ type: "error", message });
        } finally {
            setSaving(false);
        }
    }, [clearFeedbackTimer, onRecordingChange, onStatusChange, saving, showSuccess]);

    useEffect(() => {
        if (!recording) return;

        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();

            if (e.repeat || saving) return;

            const result = captureKeyboardEvent({
                code: e.code,
                key: e.key,
                ctrlKey: e.ctrlKey,
                altKey: e.altKey,
                shiftKey: e.shiftKey,
                metaKey: e.metaKey,
            });

            if (result.kind === "cancel") {
                setFeedback(null);
                void stopRecording(true);
                return;
            }

            if (result.kind === "modifiers_only") {
                setHeldModifiers(result.modifiers);
                setFeedback(null);
                return;
            }

            if (result.kind === "unsupported") {
                setHeldModifiers(result.modifiers);
                setFeedback({
                    type: "error",
                    message: result.error ?? "Combinação inválida.",
                });
                return;
            }

            if (result.kind === "ready" && result.shortcut) {
                setHeldModifiers([]);
                void applyShortcut(result.shortcut);
            }
        };

        const onKeyUp = (e: KeyboardEvent) => {
            const nextMods: string[] = [];
            if (e.ctrlKey) nextMods.push("Ctrl");
            if (e.altKey) nextMods.push("Alt");
            if (e.shiftKey) nextMods.push("Shift");
            if (e.metaKey) nextMods.push("Win");
            setHeldModifiers(nextMods);
        };

        const onBlur = () => {
            void stopRecording(true);
        };

        window.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("keyup", onKeyUp, true);
        window.addEventListener("blur", onBlur);

        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            window.removeEventListener("keyup", onKeyUp, true);
            window.removeEventListener("blur", onBlur);
        };
    }, [applyShortcut, recording, saving, stopRecording]);

    useEffect(() => {
        return () => {
            clearFeedbackTimer();
            if (recordingRef.current) {
                recordingRef.current = false;
                void invoke("shortcut_resume").catch(() => {});
            }
        };
    }, [clearFeedbackTimer]);

    const parts = formatShortcutParts(status.configured || DEFAULT_GLOBAL_SHORTCUT);
    const isDefault = status.configured === DEFAULT_GLOBAL_SHORTCUT;
    const activeWarning = !recording && !feedback && status.error ? status.error : null;

    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5">
                    <Keyboard size={14} strokeWidth={1.6} style={{ color: "var(--ink-secondary)" }} />
                    <div>
                        <p className="text-[12px] leading-tight font-medium">Atalho global</p>
                        <p className="mt-0.5 text-[11px] leading-tight" style={{ color: "var(--ink-tertiary)" }}>
                            {recording ? "Pressione a combinação · Esc cancela" : "Abre ou recolhe a ilha"}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => {
                            if (recording) {
                                void stopRecording(true);
                            } else {
                                void startRecording();
                            }
                        }}
                        disabled={saving}
                        aria-label={recording ? "Cancelar captura de atalho" : "Alterar atalho global"}
                        className="flex min-h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-medium transition-all duration-150 outline-none active:scale-[0.98]"
                        style={{
                            background: recording ? "var(--surface-hover)" : "var(--surface-elevated)",
                            color: recording ? "var(--ink-primary)" : "var(--ink-secondary)",
                            border: recording
                                ? "1px solid var(--rim-top)"
                                : status.conflict
                                  ? "1px solid rgba(248, 113, 113, 0.5)"
                                  : "1px solid var(--rim-base)",
                        }}
                    >
                        {recording ? (
                            heldModifiers.length > 0 ? (
                                <span className="flex items-center gap-1">
                                    {heldModifiers.map((mod) => (
                                        <kbd
                                            key={mod}
                                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                            style={{
                                                background: "var(--surface-elevated)",
                                                color: "var(--ink-primary)",
                                            }}
                                        >
                                            {mod}
                                        </kbd>
                                    ))}
                                    <span style={{ color: "var(--ink-tertiary)" }}>+ …</span>
                                </span>
                            ) : (
                                <span className="flex items-center gap-1.5">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                                    <span>Gravando…</span>
                                </span>
                            )
                        ) : (
                            <span className="flex items-center gap-1">
                                {parts.map((part, idx) => (
                                    <span key={`${part}-${idx}`} className="flex items-center gap-1">
                                        {idx > 0 && (
                                            <span className="text-[10px]" style={{ color: "var(--ink-tertiary)" }}>
                                                +
                                            </span>
                                        )}
                                        <kbd
                                            className="font-sans text-[11px] font-medium"
                                            style={{ color: "var(--ink-primary)" }}
                                        >
                                            {formatKeycapLabel(part)}
                                        </kbd>
                                    </span>
                                ))}
                            </span>
                        )}
                    </button>

                    {!isDefault && !recording && (
                        <button
                            type="button"
                            onClick={() => void handleReset()}
                            disabled={saving}
                            title={`Restaurar padrão (${DEFAULT_GLOBAL_SHORTCUT.replace(/\+/g, " + ")})`}
                            aria-label="Restaurar atalho padrão"
                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors duration-150 outline-none hover:bg-(--surface-hover) active:scale-95"
                            style={{
                                background: "var(--surface-elevated)",
                                color: "var(--ink-secondary)",
                                border: "1px solid var(--rim-base)",
                            }}
                        >
                            <RotateCcw size={12} strokeWidth={1.7} />
                        </button>
                    )}
                </div>
            </div>

            {(feedback || activeWarning) && (
                <div
                    role="status"
                    className="flex items-start gap-2 rounded-[9px] px-2.5 py-2 text-[11px] leading-snug"
                    style={{
                        background:
                            feedback?.type === "success"
                                ? "rgba(52, 211, 153, 0.12)"
                                : "rgba(248, 113, 113, 0.12)",
                        border:
                            feedback?.type === "success"
                                ? "1px solid rgba(52, 211, 153, 0.28)"
                                : "1px solid rgba(248, 113, 113, 0.28)",
                        color: "var(--ink-primary)",
                    }}
                >
                    {feedback?.type === "success" ? (
                        <Check size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-emerald-400" />
                    ) : (
                        <AlertTriangle size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-rose-400" />
                    )}
                    <span>{feedback ? feedback.message : activeWarning}</span>
                </div>
            )}
        </div>
    );
}
