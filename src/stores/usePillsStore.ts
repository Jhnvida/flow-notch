import { create } from "zustand";
import type { AnchorPosition, GlassTheme } from "../types";

export type PillId = "media" | "shelf" | "focus" | "agent";

export function isVerticalAnchor(anchor: AnchorPosition): boolean {
    return anchor === "center-left" || anchor === "center-right";
}

export function resolveContextualModule(
    hasActiveMedia: boolean,
    hasActiveFocus: boolean,
    hasActiveAgent = false,
): PillId {
    if (hasActiveAgent && !hasActiveMedia && !hasActiveFocus) return "agent";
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
    activeModule: PillId = "media",
    agentSessionCount = 0,
    agentGroupCount = 0,
): { width: number; height: number } {
    const vertical = isVerticalAnchor(anchor);

    if (!expanded) {
        if (showMediaCompact && showFocusCompact && !transientWide) {
            return vertical ? { width: 32, height: 288 } : { width: 288, height: 32 };
        }
        if (showMediaCompact || transientWide) {
            return vertical ? { width: 32, height: 240 } : { width: 240, height: 32 };
        }
        return vertical ? { width: 32, height: 116 } : { width: 116, height: 32 };
    }

    if (isSettingsOpen) {
        return { width: 408, height: Math.min(404, Math.max(296, viewportH - 48)) };
    }

    if (activeModule === "agent" && agentSessionCount > 1) {
        const dynamicHeight = 128 + agentGroupCount * 24 + agentSessionCount * 48;
        const maxH = Math.min(360, Math.max(220, viewportH - 48));
        return { width: 408, height: Math.min(maxH, Math.max(188, dynamicHeight)) };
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
    opacity: number;

    setAnchor: (anchor: AnchorPosition) => void;
    setActiveModule: (id: PillId) => void;
    expandContextual: (hasActiveMedia: boolean, hasActiveFocus: boolean, hasActiveAgent?: boolean) => void;
    openModule: (id: PillId) => void;
    collapse: () => void;
    toggleExpanded: (hasActiveMedia: boolean, hasActiveFocus: boolean, hasActiveAgent?: boolean) => void;
    openSettings: () => void;
    closeSettings: () => void;
    toggleSettings: () => void;
    setRecordingShortcut: (recording: boolean) => void;
    setTheme: (theme: GlassTheme) => void;
    setOpacity: (opacity: number) => void;
}

export const usePillsStore = create<PillsStore>((set) => ({
    anchor: "top-center",
    expanded: false,
    activeModule: "media",
    isSettingsOpen: false,
    isRecordingShortcut: false,
    theme: "smoked",
    opacity: 1,

    setAnchor: (anchor) => set({ anchor }),

    setActiveModule: (id) =>
        set({
            activeModule: id,
            isSettingsOpen: false,
            isRecordingShortcut: false,
        }),

    expandContextual: (hasActiveMedia, hasActiveFocus, hasActiveAgent = false) =>
        set((prev) => {
            if (prev.expanded) return prev;
            return {
                expanded: true,
                activeModule: resolveContextualModule(hasActiveMedia, hasActiveFocus, hasActiveAgent),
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

    toggleExpanded: (hasActiveMedia, hasActiveFocus, hasActiveAgent = false) =>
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
                activeModule: resolveContextualModule(hasActiveMedia, hasActiveFocus, hasActiveAgent),
                isSettingsOpen: false,
            };
        }),

    openSettings: () =>
        set({
            expanded: true,
            isSettingsOpen: true,
        }),

    closeSettings: () =>
        set({
            isSettingsOpen: false,
            isRecordingShortcut: false,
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
        document.documentElement.dataset.theme = theme;
        set({ theme });
    },

    setOpacity: (opacity) => {
        const clamped = Math.min(1, Math.max(0.45, opacity));
        document.documentElement.style.setProperty("--notch-opacity", clamped.toFixed(2));
        document.documentElement.style.setProperty(
            "--notch-blur",
            clamped < 0.99 ? `${Math.round((1 - clamped) * 32)}px` : "0px",
        );
        set({ opacity: clamped });
    },
}));
