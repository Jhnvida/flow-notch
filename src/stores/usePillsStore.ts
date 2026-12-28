import { create } from "zustand";
import type { AnchorPosition, GlassTheme } from "../types";

export type PillId = "media" | "shelf" | "focus";

export interface PillConfig {
    enabled: boolean;
    anchor: AnchorPosition;
}

export interface PillsSettings {
    media: PillConfig;
    shelf: PillConfig;
    focus: PillConfig;
}

export function isVerticalAnchor(anchor: AnchorPosition): boolean {
    return anchor === "center-left" || anchor === "center-right";
}

export function getPillDimensions(
    id: PillId,
    expanded: boolean,
    anchor: AnchorPosition,
    isSettingsOpen = false,
    hasActiveMedia = false,
): { width: number; height: number } {
    const vertical = isVerticalAnchor(anchor);

    if (!expanded) {
        if (id === "media" && hasActiveMedia) {
            return vertical ? { width: 32, height: 240 } : { width: 240, height: 32 };
        }
        return vertical ? { width: 32, height: 116 } : { width: 116, height: 32 };
    }

    if (id === "media") {
        if (isSettingsOpen) {
            return { width: 392, height: 384 };
        }
        return { width: 392, height: 168 };
    }

    if (id === "shelf") {
        return { width: 376, height: 160 };
    }

    return { width: 352, height: 160 };
}

interface PillsStore {
    configs: PillsSettings;
    expanded: Record<PillId, boolean>;
    isSettingsOpen: boolean;
    isRecordingShortcut: boolean;
    theme: GlassTheme;
    opacity: number;

    setConfigs: (configs: PillsSettings) => void;
    setPillAnchor: (id: PillId, anchor: AnchorPosition) => void;
    setPillEnabled: (id: PillId, enabled: boolean) => void;
    expandPill: (id: PillId) => void;
    collapsePill: (id: PillId) => void;
    collapseAll: () => void;
    toggleMediaPill: () => void;
    openSettings: () => void;
    closeSettings: () => void;
    toggleSettings: () => void;
    setRecordingShortcut: (recording: boolean) => void;
    setTheme: (theme: GlassTheme) => void;
    setOpacity: (opacity: number) => void;
}

export const usePillsStore = create<PillsStore>((set) => ({
    configs: {
        media: { enabled: true, anchor: "top-center" },
        shelf: { enabled: true, anchor: "center-left" },
        focus: { enabled: true, anchor: "center-right" },
    },
    expanded: {
        media: false,
        shelf: false,
        focus: false,
    },
    isSettingsOpen: false,
    isRecordingShortcut: false,
    theme: "smoked",
    opacity: 1,

    setConfigs: (configs) => set({ configs }),

    setPillAnchor: (id, anchor) =>
        set((prev) => ({
            configs: {
                ...prev.configs,
                [id]: { ...prev.configs[id], anchor },
            },
        })),

    setPillEnabled: (id, enabled) =>
        set((prev) => ({
            configs: {
                ...prev.configs,
                [id]: { ...prev.configs[id], enabled },
            },
            expanded: enabled ? prev.expanded : { ...prev.expanded, [id]: false },
        })),

    expandPill: (id) =>
        set((prev) => ({
            expanded: { ...prev.expanded, [id]: true },
        })),

    collapsePill: (id) =>
        set((prev) => ({
            expanded: { ...prev.expanded, [id]: false },
            isSettingsOpen: id === "media" ? false : prev.isSettingsOpen,
            isRecordingShortcut: id === "media" ? false : prev.isRecordingShortcut,
        })),

    collapseAll: () =>
        set({
            expanded: { media: false, shelf: false, focus: false },
            isSettingsOpen: false,
            isRecordingShortcut: false,
        }),

    toggleMediaPill: () =>
        set((prev) => {
            const next = !prev.expanded.media;
            return {
                expanded: { ...prev.expanded, media: next },
                isSettingsOpen: next ? prev.isSettingsOpen : false,
                isRecordingShortcut: next ? prev.isRecordingShortcut : false,
            };
        }),

    openSettings: () =>
        set((prev) => ({
            configs: {
                ...prev.configs,
                media: { ...prev.configs.media, enabled: true },
            },
            expanded: { ...prev.expanded, media: true },
            isSettingsOpen: true,
        })),

    closeSettings: () => set({ isSettingsOpen: false, isRecordingShortcut: false }),

    toggleSettings: () =>
        set((prev) =>
            prev.isSettingsOpen
                ? { isSettingsOpen: false, isRecordingShortcut: false }
                : {
                      expanded: { ...prev.expanded, media: true },
                      isSettingsOpen: true,
                  },
        ),

    setRecordingShortcut: (isRecordingShortcut) => set({ isRecordingShortcut }),

    setTheme: (theme) => {
        document.documentElement.setAttribute("data-theme", theme);
        set({ theme });
    },

    setOpacity: (raw) => {
        const opacity = Math.min(1, Math.max(0.45, raw));
        const root = document.documentElement;
        root.style.setProperty("--notch-opacity", opacity.toFixed(3));
        if (opacity < 0.99) {
            const blurPx = Math.round((1 - opacity) * 64 + 16);
            root.style.setProperty("--notch-blur", `${blurPx}px`);
            root.style.setProperty("--notch-saturate", "175%");
        } else {
            root.style.setProperty("--notch-blur", "0px");
            root.style.setProperty("--notch-saturate", "100%");
        }
        set({ opacity });
    },
}));
