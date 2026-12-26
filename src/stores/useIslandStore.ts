import { create } from "zustand";
import type { AnchorPosition, CompactSource, GlassTheme, IslandDimensions, IslandState, IslandTab } from "../types";

export function isSideAnchor(anchor: AnchorPosition): boolean {
    return anchor.endsWith("-left") || anchor.endsWith("-right");
}

export function getIslandDimensions(
    state: IslandState,
    _activeTab: IslandTab,
    compactSource: CompactSource,
    anchor: AnchorPosition = "top-center",
): IslandDimensions {
    const side = isSideAnchor(anchor);

    if (state === "idle") {
        if (side) {
            return { width: 24, height: 104, borderRadius: 12 };
        }
        return { width: 104, height: 24, borderRadius: 12 };
    }

    if (state === "compact") {
        if (side) {
            if (compactSource === "focus") {
                return { width: 34, height: 116, borderRadius: 17 };
            }
            if (compactSource === "both") {
                return { width: 36, height: 296, borderRadius: 18 };
            }
            return { width: 36, height: 240, borderRadius: 18 };
        }

        if (compactSource === "focus") {
            return { width: 116, height: 34, borderRadius: 17 };
        }
        if (compactSource === "both") {
            return { width: 296, height: 36, borderRadius: 18 };
        }
        return { width: 240, height: 36, borderRadius: 18 };
    }

    return { width: 400, height: 176, borderRadius: 14 };
}

interface IslandStore {
    state: IslandState;
    activeTab: IslandTab;
    compactSource: CompactSource;
    theme: GlassTheme;
    anchor: AnchorPosition;
    expand: (tab?: IslandTab) => void;
    collapse: () => void;
    setActiveTab: (tab: IslandTab) => void;
    setCompactSource: (source: CompactSource) => void;
    setTheme: (theme: GlassTheme) => void;
    setAnchor: (anchor: AnchorPosition) => void;
    toggleTheme: () => void;
}

export const useIslandStore = create<IslandStore>((set, get) => ({
    state: "idle",
    activeTab: "media",
    compactSource: null,
    theme: "smoked",
    anchor: "top-center",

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

    setAnchor: (anchor) => set({ anchor }),

    toggleTheme: () => {
        const next: GlassTheme = get().theme === "smoked" ? "crystal" : "smoked";
        document.documentElement.setAttribute("data-theme", next);
        set({ theme: next });
    },
}));
