import { create } from "zustand";
import { playFocusChime } from "../utils/sound";
import { useIslandStore } from "./useIslandStore";

export type FocusPreset = 25 | 50;

export type FocusPhase = "focus" | "break";

export type FocusStatus = "idle" | "running" | "paused" | "completed";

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

    setPreset: (preset: FocusPreset) => void;
    start: () => void;
    pause: () => void;
    toggleStartPause: () => void;
    reset: () => void;
    startBreak: () => void;
    skipToNextFocus: () => void;
    toggleSound: () => void;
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

    setPreset: (preset) => {
        const { focusMs } = getPresetDurationsMs(preset);
        useIslandStore.getState().setCompactSource(null);
        set({
            preset,
            phase: "focus",
            status: "idle",
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
    },

    start: () => {
        const state = get();
        const baseMs = state.status === "paused" ? state.remainingMs : state.durationMs;
        const now = Date.now();
        useIslandStore.getState().setCompactSource("focus");
        set({
            status: "running",
            remainingMs: baseMs,
            endsAt: now + baseMs,
        });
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
        useIslandStore.getState().setCompactSource(null);
        set({
            phase: "focus",
            status: "idle",
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
    },

    startBreak: () => {
        const { breakMs } = getPresetDurationsMs(get().preset);
        const now = Date.now();
        useIslandStore.getState().setCompactSource("focus");
        set({
            phase: "break",
            status: "running",
            durationMs: breakMs,
            remainingMs: breakMs,
            endsAt: now + breakMs,
        });
    },

    skipToNextFocus: () => {
        const state = get();
        const { focusMs } = getPresetDurationsMs(state.preset);
        const nextCycle = state.cycle >= state.totalCycles ? 1 : state.cycle + 1;
        useIslandStore.getState().setCompactSource(null);
        set({
            phase: "focus",
            status: "idle",
            cycle: nextCycle,
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAt: null,
        });
    },

    toggleSound: () => set((prev) => ({ soundEnabled: !prev.soundEnabled })),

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

        if (state.soundEnabled) {
            playFocusChime(state.phase === "focus" ? "focus-done" : "break-done");
        }

        useIslandStore.getState().expand("focus");

        if (state.phase === "focus") {
            set({
                status: "completed",
                remainingMs: 0,
                endsAt: null,
            });
        } else {
            const { focusMs } = getPresetDurationsMs(state.preset);
            const nextCycle = state.cycle >= state.totalCycles ? 1 : state.cycle + 1;
            useIslandStore.getState().setCompactSource(null);
            set({
                phase: "focus",
                status: "idle",
                cycle: nextCycle,
                durationMs: focusMs,
                remainingMs: focusMs,
                endsAt: null,
            });
        }
    },
}));
