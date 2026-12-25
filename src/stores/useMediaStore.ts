import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { useFocusStore } from "./useFocusStore";
import { useIslandStore } from "./useIslandStore";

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
    audioLevels: [number, number, number, number];
    applyState: (payload: MediaPayload) => void;
    setAudioLevels: (levels: [number, number, number, number]) => void;
    playPause: () => void;
    next: () => void;
    previous: () => void;
    seek: (positionSecs: number) => void;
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
    audioLevels: [0.18, 0.18, 0.18, 0.18],

    setAudioLevels: (audioLevels) => set({ audioLevels }),

    applyState: (payload) => {
        set(payload);

        const focusStatus = useFocusStore.getState().status;
        const island = useIslandStore.getState();

        if (payload.hasSession && payload.title.length > 0) {
            if (focusStatus !== "running") {
                island.setCompactSource("media");
            }
        } else if (island.compactSource === "media") {
            island.setCompactSource(focusStatus === "running" || focusStatus === "paused" ? "focus" : null);
        }
    },

    playPause: () => {
        if (!get().hasSession) return;
        set((prev) => ({
            isPlaying: !prev.isPlaying,
            lastUpdatedMs: Date.now(),
        }));
        invoke("media_play_pause").catch(() => {});
    },

    next: () => {
        if (!get().hasSession) return;
        invoke("media_next").catch(() => {});
    },

    previous: () => {
        if (!get().hasSession) return;
        invoke("media_previous").catch(() => {});
    },

    seek: (positionSecs) => {
        const state = get();
        if (!state.hasSession || state.durationSecs <= 0) return;
        const clamped = Math.max(0, Math.min(state.durationSecs, positionSecs));
        set({
            positionSecs: clamped,
            lastUpdatedMs: Date.now(),
        });
        invoke("media_seek", { positionSecs: clamped }).catch(() => {});
    },
}));
