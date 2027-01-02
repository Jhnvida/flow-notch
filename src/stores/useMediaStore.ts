import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { logIpcError } from "../utils/ipc";

export interface MediaPayload {
    hasSession: boolean;
    title: string;
    artist: string;
    album: string;
    isPlaying: boolean;
    positionSecs: number;
    durationSecs: number;
    canSeek: boolean;
    canNext: boolean;
    canPrevious: boolean;
    thumbnail: string | null;
    lastUpdatedMs: number;
    sourceAppName?: string;
}

export interface MediaSessionSummary {
    appId: string;
    appName: string;
    title: string;
    isPlaying: boolean;
    isActive: boolean;
}

export function formatSeconds(totalSeconds: number): string {
    if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "0:00";
    const clamped = Math.floor(totalSeconds);
    const hours = Math.floor(clamped / 3600);
    const minutes = Math.floor((clamped % 3600) / 60);
    const seconds = clamped % 60;

    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

interface MediaStore extends MediaPayload {
    sourceAppName: string;
    sessions: MediaSessionSummary[];
    audioLevels: [number, number, number, number];
    applyState: (payload: MediaPayload) => void;
    applySessions: (sessions: MediaSessionSummary[]) => void;
    setAudioLevels: (levels: [number, number, number, number]) => void;
    playPause: () => void;
    pauseIfPlaying: () => void;
    next: () => void;
    previous: () => void;
    seek: (positionSecs: number) => void;
    selectSession: (appId: string) => void;
}

export const useMediaStore = create<MediaStore>((set, get) => ({
    hasSession: false,
    title: "",
    artist: "",
    album: "",
    isPlaying: false,
    positionSecs: 0,
    durationSecs: 0,
    canSeek: false,
    canNext: false,
    canPrevious: false,
    thumbnail: null,
    lastUpdatedMs: 0,
    sourceAppName: "",
    sessions: [],
    audioLevels: [0.18, 0.18, 0.18, 0.18],

    setAudioLevels: (audioLevels) => set({ audioLevels }),

    applyState: (payload) => {
        set({
            ...payload,
            sourceAppName: payload.sourceAppName ?? "",
        });
    },

    applySessions: (sessions) => set({ sessions }),

    playPause: () => {
        const prev = get();
        if (!prev.hasSession) return;
        const now = Date.now();
        const elapsed = prev.isPlaying && prev.lastUpdatedMs > 0 ? Math.max(0, (now - prev.lastUpdatedMs) / 1000) : 0;
        const frozenPos =
            prev.durationSecs > 0 ? Math.min(prev.durationSecs, prev.positionSecs + elapsed) : prev.positionSecs;

        set({
            isPlaying: !prev.isPlaying,
            positionSecs: frozenPos,
            lastUpdatedMs: now,
        });
        invoke("media_play_pause").catch((err) => logIpcError("media_play_pause", err));
    },

    pauseIfPlaying: () => {
        const state = get();
        if (!state.hasSession || !state.isPlaying) return;
        state.playPause();
    },

    next: () => {
        if (!get().hasSession) return;
        invoke("media_next").catch((err) => logIpcError("media_next", err));
    },

    previous: () => {
        if (!get().hasSession) return;
        invoke("media_previous").catch((err) => logIpcError("media_previous", err));
    },

    seek: (positionSecs) => {
        const state = get();
        if (!state.hasSession || state.durationSecs <= 0) return;
        const clamped = Math.max(0, Math.min(state.durationSecs, positionSecs));
        set({
            positionSecs: clamped,
            lastUpdatedMs: Date.now(),
        });
        invoke("media_seek", { positionSecs: clamped }).catch((err) => logIpcError("media_seek", err));
    },

    selectSession: (appId) => {
        invoke("media_select_session", { appId }).catch((err) => logIpcError("media_select_session", err));
    },
}));
