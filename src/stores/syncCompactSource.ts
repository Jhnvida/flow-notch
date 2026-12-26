import { useFocusStore } from "./useFocusStore";
import { useIslandStore } from "./useIslandStore";
import { useMediaStore } from "./useMediaStore";

export function syncCompactSource(): void {
    const media = useMediaStore.getState();
    const focus = useFocusStore.getState();

    const mediaActive = media.hasSession && media.title.length > 0;
    const focusActive = focus.status === "running" || focus.status === "paused";

    if (mediaActive && focusActive) {
        useIslandStore.getState().setCompactSource("both");
    } else if (focusActive) {
        useIslandStore.getState().setCompactSource("focus");
    } else if (mediaActive) {
        useIslandStore.getState().setCompactSource("media");
    } else {
        useIslandStore.getState().setCompactSource(null);
    }
}
