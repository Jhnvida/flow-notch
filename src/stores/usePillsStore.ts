import { create } from "zustand";
import type { AnchorPosition, GlassTheme } from "../types";

export type PillId = "media" | "shelf" | "focus";
export type ThemePreference = GlassTheme | "system";

export const MIN_OPACITY = 0.68;
export const DEFAULT_OPACITY = 0.86;

export function isVerticalAnchor(anchor: AnchorPosition): boolean {
    return anchor === "center-left" || anchor === "center-right";
}

export function resolveContextualModule(hasActiveMedia: boolean, hasActiveFocus: boolean): PillId {
    if (hasActiveFocus && !hasActiveMedia) return "focus";
    return "media";
}

export function getUnifiedNotchDimensions(
    anchor: AnchorPosition,
    expanded: boolean,
    isSettingsOpen: boolean,
    showMediaCompact: boolean,
    showFocusCompact: boolean,
    transientWide = false,
    viewportH = 900,
): { width: number; height: number } {
    const vertical = isVerticalAnchor(anchor);

    if (!expanded) {
        if (showMediaCompact && showFocusCompact && !transientWide) {
            return vertical ? { width: 30, height: 316 } : { width: 316, height: 30 };
        }
        if (showMediaCompact || transientWide) {
            return vertical ? { width: 30, height: 264 } : { width: 264, height: 30 };
        }
        return vertical ? { width: 30, height: 164 } : { width: 164, height: 30 };
    }

    if (isSettingsOpen) {
        return { width: 408, height: Math.min(436, Math.max(300, viewportH - 48)) };
    }

    return { width: 408, height: 188 };
}

interface PillsStore {
    anchor: AnchorPosition;
    expanded: boolean;
    activeModule: PillId;
    isSettingsOpen: boolean;
    isRecordingShortcut: boolean;
    theme: GlassTheme;
    themePreference: ThemePreference;
    opacity: number;
    focusSoundEnabled: boolean;
    focusPauseMediaOnDone: boolean;

    setAnchor: (anchor: AnchorPosition) => void;
    setActiveModule: (id: PillId) => void;
    expandContextual: (hasActiveMedia: boolean, hasActiveFocus: boolean) => void;
    openModule: (id: PillId) => void;
    collapse: () => void;
    toggleExpanded: (hasActiveMedia: boolean, hasActiveFocus: boolean) => void;
    openSettings: () => void;
    toggleSettings: () => void;
    setRecordingShortcut: (recording: boolean) => void;
    setTheme: (theme: GlassTheme) => void;
    setThemePreference: (pref: ThemePreference) => void;
    setOpacity: (opacity: number) => void;
    setFocusPrefs: (prefs: { soundEnabled?: boolean; pauseMediaOnDone?: boolean }) => void;
}

export const usePillsStore = create<PillsStore>((set) => ({
    anchor: "top-center",
    expanded: false,
    activeModule: "media",
    isSettingsOpen: false,
    isRecordingShortcut: false,
    theme: "smoked",
    themePreference: "smoked",
    opacity: DEFAULT_OPACITY,
    focusSoundEnabled: true,
    focusPauseMediaOnDone: false,

    setAnchor: (anchor) => set({ anchor }),

    setActiveModule: (id) =>
        set({
            activeModule: id,
            isSettingsOpen: false,
            isRecordingShortcut: false,
        }),

    expandContextual: (hasActiveMedia, hasActiveFocus) =>
        set((prev) => {
            if (prev.expanded) return prev;
            return {
                expanded: true,
                activeModule: resolveContextualModule(hasActiveMedia, hasActiveFocus),
            };
        }),

    openModule: (id) =>
        set({
            expanded: true,
            activeModule: id,
            isSettingsOpen: false,
            isRecordingShortcut: false,
        }),

    collapse: () =>
        set({
            expanded: false,
            isSettingsOpen: false,
            isRecordingShortcut: false,
        }),

    toggleExpanded: (hasActiveMedia, hasActiveFocus) =>
        set((prev) => {
            if (prev.expanded) {
                return {
                    expanded: false,
                    isSettingsOpen: false,
                    isRecordingShortcut: false,
                };
            }
            return {
                expanded: true,
                activeModule: resolveContextualModule(hasActiveMedia, hasActiveFocus),
                isSettingsOpen: false,
            };
        }),

    openSettings: () =>
        set({
            expanded: true,
            isSettingsOpen: true,
        }),

    toggleSettings: () =>
        set((prev) =>
            prev.isSettingsOpen
                ? {
                      isSettingsOpen: false,
                      isRecordingShortcut: false,
                  }
                : {
                      expanded: true,
                      isSettingsOpen: true,
                  },
        ),

    setRecordingShortcut: (isRecordingShortcut) => set({ isRecordingShortcut }),

    setTheme: (theme) => {
        if (typeof document !== "undefined") {
            document.documentElement.dataset.theme = theme;
        }
        set({ theme });
    },

    setThemePreference: (themePreference) => set({ themePreference }),

    setOpacity: (opacity) => {
        const clamped = Math.min(1, Math.max(MIN_OPACITY, opacity));
        if (typeof document !== "undefined") {
            document.documentElement.style.setProperty("--notch-opacity", clamped.toFixed(2));
            document.documentElement.style.setProperty(
                "--notch-blur",
                clamped < 0.99 ? `${Math.round((1 - clamped) * 40)}px` : "0px",
            );
        }
        set({ opacity: clamped });
    },

    setFocusPrefs: ({ soundEnabled, pauseMediaOnDone }) =>
        set((prev) => ({
            focusSoundEnabled: soundEnabled ?? prev.focusSoundEnabled,
            focusPauseMediaOnDone: pauseMediaOnDone ?? prev.focusPauseMediaOnDone,
        })),
}));
