import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    captureKeyboardEvent,
    DEFAULT_GLOBAL_SHORTCUT,
    formatKeycapLabel,
    formatShortcutParts,
    validateShortcutClient,
} from "../src/utils/shortcuts.ts";

describe("shortcuts utility", () => {
    it("uses Alt+Shift+N as default global shortcut", () => {
        assert.equal(DEFAULT_GLOBAL_SHORTCUT, "Alt+Shift+N");
    });

    it("captures valid modifier + key combinations using physical code", () => {
        const res = captureKeyboardEvent({
            code: "KeyN",
            key: "Ñ",
            ctrlKey: false,
            altKey: true,
            shiftKey: true,
            metaKey: false,
        });
        assert.equal(res.kind, "ready");
        assert.equal(res.shortcut, "Alt+Shift+N");

        const res2 = captureKeyboardEvent({
            code: "Space",
            key: " ",
            ctrlKey: true,
            altKey: false,
            shiftKey: true,
            metaKey: false,
        });
        assert.equal(res2.kind, "ready");
        assert.equal(res2.shortcut, "Ctrl+Shift+Space");

        const res3 = captureKeyboardEvent({
            code: "F10",
            key: "F10",
            ctrlKey: true,
            altKey: true,
            shiftKey: false,
            metaKey: false,
        });
        assert.equal(res3.kind, "ready");
        assert.equal(res3.shortcut, "Ctrl+Alt+F10");
    });

    it("reports modifiers_only when only modifier keys are pressed", () => {
        const res = captureKeyboardEvent({
            code: "ShiftLeft",
            key: "Shift",
            ctrlKey: true,
            altKey: true,
            shiftKey: true,
            metaKey: false,
        });
        assert.equal(res.kind, "modifiers_only");
        assert.deepEqual(res.modifiers, ["Ctrl", "Alt", "Shift"]);
    });

    it("cancels recording on bare Escape", () => {
        const res = captureKeyboardEvent({
            code: "Escape",
            key: "Escape",
            ctrlKey: false,
            altKey: false,
            shiftKey: false,
            metaKey: false,
        });
        assert.equal(res.kind, "cancel");
    });

    it("rejects bare keys and Shift-only combinations", () => {
        const bare = captureKeyboardEvent({
            code: "KeyN",
            key: "n",
            ctrlKey: false,
            altKey: false,
            shiftKey: false,
            metaKey: false,
        });
        assert.equal(bare.kind, "unsupported");
        assert.ok(bare.error);

        const shiftOnly = captureKeyboardEvent({
            code: "KeyN",
            key: "N",
            ctrlKey: false,
            altKey: false,
            shiftKey: true,
            metaKey: false,
        });
        assert.equal(shiftOnly.kind, "unsupported");
        assert.ok(shiftOnly.error?.includes("Shift"));
    });

    it("rejects reserved Windows and editing shortcuts", () => {
        for (const combo of [
            "Ctrl+Alt+Delete",
            "Alt+F4",
            "Alt+Tab",
            "Ctrl+Shift+Escape",
            "Win+L",
            "Ctrl+C",
            "Ctrl+V",
        ]) {
            const check = validateShortcutClient(combo);
            assert.equal(check.valid, false, `Expected ${combo} to be rejected`);
            assert.ok(check.error);
        }
    });

    it("rejects unsupported keys", () => {
        const res = captureKeyboardEvent({
            code: "ContextMenu",
            key: "ContextMenu",
            ctrlKey: true,
            altKey: false,
            shiftKey: false,
            metaKey: false,
        });
        assert.equal(res.kind, "unsupported");
    });

    it("formats shortcut parts and keycap labels cleanly", () => {
        assert.deepEqual(formatShortcutParts("Alt+Shift+N"), ["Alt", "Shift", "N"]);
        assert.equal(formatKeycapLabel("Space"), "Espaço");
        assert.equal(formatKeycapLabel("Up"), "↑");
        assert.equal(formatKeycapLabel("N"), "N");
    });
});
