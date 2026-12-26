import { create } from "zustand";
import type { CompactSource, GlassTheme, IslandDimensions, IslandState, IslandTab } from "../types";

export function getIslandDimensions(
    state: IslandState,
    _activeTab: IslandTab,
    compactSource: CompactSource,
): IslandDimensions {
    if (state === "idle") {
        return { width: 104, height: 24, borderRadius: 12 };
    }

    if (state === "compact") {
        if (compactSource === "focus") {
            return { width: 116, height: 34, borderRadius: 17 };
        }
        if (compactSource === "both") {
            return { width: 296, height: 36, borderRadius: 18 };
        }
        return { width: 240, height: 36, borderRadius: 18 };
    }

    return { width: 400, height: 176, borderRadius: 20 };
}

interface IslandStore {
    state: IslandState;
    activeTab: IslandTab;
    compactSource: CompactSource;
    theme: GlassTheme;
    expand: (tab?: IslandTab) => void;
    collapse: () => void;
    setActiveTab: (tab: IslandTab) => void;
    setCompactSource: (source: CompactSource) => void;
    setTheme: (theme: GlassTheme) => void;
    toggleTheme: () => void;
}

export const useIslandStore = create<IslandStore>((set, get) => ({
    state: "idle",
    activeTab: "media",
    compactSource: null,
    theme: "smoked",

    expand: (tab) =>
        set((prev) => ({
            state: "expanded",
            activeTab: tab ?? prev.activeTab,
        })),

    collapse: () =>
        set((prev) => ({
            state: prev.compactSource ? "compact" : "idle",
        })),

    setActiveTab: (tab) => set({ activeTab: tab }),

    setCompactSource: (source) =>
        set((prev) => {
            if (prev.state === "expanded") {
                return { compactSource: source };
            }
            return {
                compactSource: source,
                state: source ? "compact" : "idle",
            };
        }),

    setTheme: (theme) => {
        document.documentElement.setAttribute("data-theme", theme);
        set({ theme });
    },

    toggleTheme: () => {
        const next: GlassTheme = get().theme === "smoked" ? "crystal" : "smoked";
        document.documentElement.setAttribute("data-theme", next);
        set({ theme: next });
    },
}));
