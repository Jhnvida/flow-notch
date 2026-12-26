export type IslandState = "idle" | "compact" | "expanded";

export type CompactSource = "media" | "focus" | "both" | null;

export type IslandTab = "media" | "shelf" | "focus";

export type GlassTheme = "smoked" | "crystal";

export type AnchorPosition =
    | "top-left"
    | "top-center"
    | "top-right"
    | "center-left"
    | "center-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right";

export interface IslandDimensions {
    width: number;
    height: number;
    borderRadius: number;
}
