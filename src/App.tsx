import { IslandShell } from "./components/island/IslandShell";
import { useIslandStore } from "./stores/useIslandStore";
import type { AnchorPosition } from "./types";

const ANCHOR_FLEX_CLASSES: Record<AnchorPosition, string> = {
    "top-left": "items-start justify-start",
    "top-center": "items-start justify-center",
    "top-right": "items-start justify-end",
    "center-left": "items-center justify-start",
    "center-right": "items-center justify-end",
    "bottom-left": "items-end justify-start",
    "bottom-center": "items-end justify-center",
    "bottom-right": "items-end justify-end",
};

function App() {
    const anchor = useIslandStore((s) => s.anchor);

    return (
        <main className={`flex h-full w-full p-5 ${ANCHOR_FLEX_CLASSES[anchor]}`}>
            <IslandShell />
        </main>
    );
}

export default App;
