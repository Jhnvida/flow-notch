import { create } from "zustand";

export type FocusPreset = 25 | 50;

export type FocusPhase = "focus" | "break";

export type FocusStatus = "idle" | "running" | "paused" | "completed";

export interface FocusCompletionAlert {
    id: number;
    kind: "focus-done" | "break-done";
}

const TOTAL_CYCLES = 4;

function monotonicNow(): number {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function getPresetDurationsMs(preset: FocusPreset): {
    focusMs: number;
    breakMs: number;
    longBreakMs: number;
} {
    return preset === 25
        ? {
              focusMs: 25 * 60 * 1000,
              breakMs: 5 * 60 * 1000,
              longBreakMs: 15 * 60 * 1000,
          }
        : {
              focusMs: 50 * 60 * 1000,
              breakMs: 10 * 60 * 1000,
              longBreakMs: 20 * 60 * 1000,
          };
}

export function getBreakDurationMsForCycle(preset: FocusPreset, cycle: number, totalCycles = TOTAL_CYCLES): number {
    const durations = getPresetDurationsMs(preset);
    return cycle >= totalCycles ? durations.longBreakMs : durations.breakMs;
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
    endsAtMono: number | null;
    completionAlert: FocusCompletionAlert | null;

    setPreset: (preset: FocusPreset) => void;
    start: () => void;
    pause: () => void;
    toggleStartPause: () => void;
    reset: () => void;
    startBreak: () => void;
    extendFocus: (minutes?: number) => void;
    skipToNextFocus: () => void;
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
    endsAtMono: null,
    completionAlert: null,

    setPreset: (preset) => {
        const state = get();
        if (state.status === "running") return;
        const { focusMs } = getPresetDurationsMs(preset);
        set({
            preset,
            phase: "focus",
            status: "idle",
            durationMs: focusMs,
            remainingMs: focusMs,
            endsAtMono: null,
            completionAlert: null,
        });
    },

    start: () => {
        const state = get();
        const baseMs = state.status === "paused" ? state.remainingMs : state.durationMs;
        const now = monotonicNow();
        set({
            status: "running",
            remainingMs: baseMs,
            endsAtMono: now + baseMs,
            completionAlert: null,
        });
    },

    pause: () => {
        const state = get();
        if (state.status !== "running") return;
        const remaining =
            state.endsAtMono !== null ? Math.max(0, state.endsAtMono - monotonicNow()) : state.remainingMs;
        set({
            status: "paused",
            remainingMs: remaining,
            endsAtMono: null,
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
            endsAtMono: null,
            completionAlert: null,
        });
    },

    startBreak: () => {
        const state = get();
        const breakMs = getBreakDurationMsForCycle(state.preset, state.cycle, state.totalCycles);
        const now = monotonicNow();
        set({
            phase: "break",
            status: "running",
            durationMs: breakMs,
            remainingMs: breakMs,
            endsAtMono: now + breakMs,
            completionAlert: null,
        });
    },

    extendFocus: (minutes = 5) => {
        const extraMs = Math.max(1, minutes) * 60 * 1000;
        const state = get();
        const now = monotonicNow();
        if (state.status === "completed" && state.phase === "focus") {
            set({
                status: "running",
                durationMs: extraMs,
                remainingMs: extraMs,
                endsAtMono: now + extraMs,
                completionAlert: null,
            });
            return;
        }
        if (state.status === "running" && state.endsAtMono !== null) {
            const nextRemaining = Math.max(0, state.endsAtMono - now) + extraMs;
            set({
                durationMs: state.durationMs + extraMs,
                remainingMs: nextRemaining,
                endsAtMono: now + nextRemaining,
            });
        }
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
            endsAtMono: null,
            completionAlert: null,
        });
    },

    clearCompletionAlert: () => set({ completionAlert: null }),

    tick: () => {
        const state = get();
        if (state.status !== "running" || state.endsAtMono === null) return;

        const remaining = Math.max(0, state.endsAtMono - monotonicNow());
        if (remaining > 0) {
            if (Math.ceil(remaining / 1000) !== Math.ceil(state.remainingMs / 1000)) {
                set({ remainingMs: remaining });
            }
            return;
        }

        const kind = state.phase === "focus" ? "focus-done" : "break-done";
        const alert: FocusCompletionAlert = { id: Date.now(), kind };

        if (state.phase === "focus") {
            set({
                status: "completed",
                remainingMs: 0,
                endsAtMono: null,
                completionAlert: alert,
            });
        } else {
            const { focusMs } = getPresetDurationsMs(state.preset);
            const nextCycle = state.cycle >= state.totalCycles ? 1 : state.cycle + 1;
            set({
                phase: "focus",
                status: "idle",
                cycle: nextCycle,
                durationMs: focusMs,
                remainingMs: focusMs,
                endsAtMono: null,
                completionAlert: alert,
            });
        }
    },
}));
