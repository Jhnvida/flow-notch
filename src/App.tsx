import { IslandShell } from "./components/island/IslandShell";
import { SettingsWindow } from "./components/settings/SettingsWindow";

function App() {
    const isSettingsWindow = new URLSearchParams(window.location.search).get("window") === "settings";

    if (isSettingsWindow) {
        return <SettingsWindow />;
    }

    return (
        <main className="flex h-full w-full items-start justify-center pt-1">
            <IslandShell />
        </main>
    );
}

export default App;
