export type IslandState = "idle" | "compact" | "expanded";

export type CompactSource = "media" | "focus" | "both" | null;

export type IslandTab = "media" | "shelf" | "focus";

export type GlassTheme = "smoked" | "crystal";

export interface IslandDimensions {
    width: number;
    height: number;
    borderRadius: number;
}
