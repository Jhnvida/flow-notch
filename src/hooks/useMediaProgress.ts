import { useEffect, useState } from "react";
import { useMediaStore } from "../stores/useMediaStore";

export interface MediaProgressSnapshot {
    displayPos: number;
    durationSecs: number;
    progress: number;
    hasDuration: boolean;
    isPlaying: boolean;
}

export function useMediaProgress(): MediaProgressSnapshot {
    const hasSession = useMediaStore((s) => s.hasSession);
    const isPlaying = useMediaStore((s) => s.isPlaying);
    const positionSecs = useMediaStore((s) => s.positionSecs);
    const durationSecs = useMediaStore((s) => s.durationSecs);
    const lastUpdatedMs = useMediaStore((s) => s.lastUpdatedMs);

    const [displayPos, setDisplayPos] = useState(positionSecs);

    useEffect(() => {
        if (!hasSession || durationSecs <= 0) {
            setDisplayPos(0);
            return;
        }
        if (isPlaying && lastUpdatedMs > 0) {
            const elapsed = Math.max(0, (Date.now() - lastUpdatedMs) / 1000);
            setDisplayPos(Math.min(durationSecs, positionSecs + elapsed));
        } else {
            setDisplayPos(Math.min(durationSecs, Math.max(0, positionSecs)));
        }
    }, [hasSession, isPlaying, positionSecs, durationSecs, lastUpdatedMs]);

    useEffect(() => {
        if (!hasSession || !isPlaying || durationSecs <= 0) return;

        const id = window.setInterval(() => {
            const elapsed = Math.max(0, (Date.now() - lastUpdatedMs) / 1000);
            setDisplayPos(Math.min(durationSecs, positionSecs + elapsed));
        }, 500);

        return () => window.clearInterval(id);
    }, [hasSession, isPlaying, positionSecs, durationSecs, lastUpdatedMs]);

    const hasDuration = hasSession && durationSecs > 0;
    const progress = hasDuration ? Math.min(1, Math.max(0, displayPos / durationSecs)) : 0;

    return {
        displayPos,
        durationSecs,
        progress,
        hasDuration,
        isPlaying,
    };
}
