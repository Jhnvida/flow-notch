let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedCtx || sharedCtx.state === "closed") {
        sharedCtx = new Ctor();
    }
    if (sharedCtx.state === "suspended") {
        void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
}

export function playFocusChime(kind: "focus-done" | "break-done"): void {
    try {
        const ctx = getAudioContext();
        if (!ctx) return;

        const now = ctx.currentTime;
        const notes = kind === "focus-done" ? [587.33, 880.0] : [659.25, 523.25];

        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now + idx * 0.14);

            gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
            gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.14 + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.42);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + idx * 0.14);
            osc.stop(now + idx * 0.14 + 0.45);
        });
    } catch {}
}
