import { create } from "zustand";
import { playFocusChime } from "../utils/sound";
import { syncCompactSource } from "./syncCompactSource";

export type FocusPreset = 25 | 50;

export type FocusPhase = "focus" | "break";

export type FocusStatus = "idle" | "running" | "paused" | "completed";

export interface FocusCompletionAlert {
    id: number;
    kind: "focus-done" | "break-done";
}

const TOTAL_CYCLES = 4;

export function getPresetDurationsMs(preset: FocusPreset): {
    focusMs: number;
    breakMs: number;
} {
    return preset === 25
        ? { focusMs: 25 * 60 * 1000, breakMs: 5 * 60 * 1000 }
        : { focusMs: 50 * 60 * 1000, breakMs: 10 * 60 * 1000 };
}

export function formatTimeMs(ms: number): string {
    const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

interface FocusStore {
    preset: FocusPreset;
    phase: FocusPhase;
    status: FocusStatus;
    cycle: number;
    totalCycles: number;
    durationMs: number;
    remainingMs: number;
    endsAt: number | null;
    soundEnabled: boolean;
    completionAlert: FocusCompletionAlert | null;

    setPreset: (preset: FocusPreset) => void;
    start: () => void;
    pause: () => void;
    toggleStartPause: () => void;
    reset: () => void;
    startBreak: () => void;
    skipToNextFocus: () => void;
    toggleSound: () => void;
    clearCompletionAlert: () => void;
    tick: () => void;
}

const initialDurations = getPresetDurationsMs(25);

export const useFocusStore = create<FocusStore>((set, get) => ({
    preset: 25,
    phase: "focus",
    status: "idle",
    cycle: 1,
    totalCycles: TOTAL_CYCLES,
    durationMs: initialDurations.focusMs,
    remainingMs: initialDurations.focusMs,
    endsAt: null,
    soundEnabled: true,
    completionAlert: null,

    setPreset: (preset) => {
        const { focusMs } = getPresetDurationsMs(preset);
        set({
            preset,
            phase: "focus",
            status: "idle",
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
        syncCompactSource();
    },

    start: () => {
        const state = get();
        const baseMs = state.status === "paused" ? state.remainingMs : state.durationMs;
        const now = Date.now();
        set({
            status: "running",
            remainingMs: baseMs,
            endsAt: now + baseMs,
        });
        syncCompactSource();
    },

    pause: () => {
        const state = get();
        if (state.status !== "running") return;
        const remaining = state.endsAt !== null ? Math.max(0, state.endsAt - Date.now()) : state.remainingMs;
        set({
            status: "paused",
            remainingMs: remaining,
            endsAt: null,
        });
    },

    toggleStartPause: () => {
        const state = get();
        if (state.status === "running") {
            state.pause();
        } else if (state.status === "completed") {
            if (state.phase === "focus") {
                state.startBreak();
            } else {
                state.skipToNextFocus();
            }
        } else {
            state.start();
        }
    },

    reset: () => {
        const { focusMs } = getPresetDurationsMs(get().preset);
        set({
            phase: "focus",
            status: "idle",
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
        syncCompactSource();
    },

    startBreak: () => {
        const { breakMs } = getPresetDurationsMs(get().preset);
        const now = Date.now();
        set({
            phase: "break",
            status: "running",
            durationMs: breakMs,
            remainingMs: breakMs,
            endsAt: now + breakMs,
        });
        syncCompactSource();
    },

    skipToNextFocus: () => {
        const state = get();
        const { focusMs } = getPresetDurationsMs(state.preset);
        const nextCycle = state.cycle >= state.totalCycles ? 1 : state.cycle + 1;
        set({
            phase: "focus",
            status: "idle",
            cycle: nextCycle,
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
        syncCompactSource();
    },

    toggleSound: () => set((prev) => ({ soundEnabled: !prev.soundEnabled })),

    clearCompletionAlert: () => set({ completionAlert: null }),

    tick: () => {
        const state = get();
        if (state.status !== "running" || state.endsAt === null) return;

        const remaining = Math.max(0, state.endsAt - Date.now());
        if (remaining > 0) {
            if (Math.ceil(remaining / 1000) !== Math.ceil(state.remainingMs / 1000)) {
                set({ remainingMs: remaining });
            }
            return;
        }

        const kind = state.phase === "focus" ? "focus-done" : "break-done";
        if (state.soundEnabled) {
            playFocusChime(kind);
        }

        const alert: FocusCompletionAlert = { id: Date.now(), kind };

        if (state.phase === "focus") {
            set({
                status: "completed",
                remainingMs: 0,
                endsAt: null,
                completionAlert: alert,
            });
            syncCompactSource();
        } else {
            const { focusMs } = getPresetDurationsMs(state.preset);
            const nextCycle = state.cycle >= state.totalCycles ? 1 : state.cycle + 1;
            set({
                phase: "focus",
                status: "idle",
                cycle: nextCycle,
                durationMs: focusMs,
                remainingMs: focusMs,
                endsAt: null,
                completionAlert: alert,
            });
            syncCompactSource();
        }
    },
}));
