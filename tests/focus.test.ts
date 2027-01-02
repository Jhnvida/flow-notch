import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    formatTimeMs,
    getBreakDurationMsForCycle,
    getPresetDurationsMs,
    useFocusStore,
} from "../src/stores/useFocusStore.ts";

describe("focus store & pomodoro rules", () => {
    it("formats milliseconds cleanly with ceiling rounding", () => {
        assert.equal(formatTimeMs(25 * 60 * 1000), "25:00");
        assert.equal(formatTimeMs(61_100), "01:02");
        assert.equal(formatTimeMs(0), "00:00");
    });

    it("provides short breaks on cycles 1-3 and long breaks on cycle 4", () => {
        assert.equal(getBreakDurationMsForCycle(25, 1, 4), 5 * 60 * 1000);
        assert.equal(getBreakDurationMsForCycle(25, 3, 4), 5 * 60 * 1000);
        assert.equal(getBreakDurationMsForCycle(25, 4, 4), 15 * 60 * 1000);

        assert.equal(getBreakDurationMsForCycle(50, 2, 4), 10 * 60 * 1000);
        assert.equal(getBreakDurationMsForCycle(50, 4, 4), 20 * 60 * 1000);
    });

    it("prevents destructive preset switching while timer is running", () => {
        useFocusStore.getState().reset();
        useFocusStore.getState().setPreset(25);
        useFocusStore.getState().start();

        useFocusStore.getState().setPreset(50);
        assert.equal(useFocusStore.getState().preset, 25);
        assert.equal(useFocusStore.getState().status, "running");

        useFocusStore.getState().pause();
        useFocusStore.getState().setPreset(50);
        assert.equal(useFocusStore.getState().preset, 50);
        assert.equal(useFocusStore.getState().durationMs, getPresetDurationsMs(50).focusMs);
        useFocusStore.getState().reset();
    });

    it("extends running focus session by +5 minutes", () => {
        useFocusStore.getState().reset();
        useFocusStore.getState().setPreset(25);
        useFocusStore.getState().start();
        const beforeDuration = useFocusStore.getState().durationMs;

        useFocusStore.getState().extendFocus(5);
        assert.equal(useFocusStore.getState().durationMs, beforeDuration + 5 * 60 * 1000);
        useFocusStore.getState().reset();
    });
});
