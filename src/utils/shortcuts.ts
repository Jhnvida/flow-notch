export const DEFAULT_GLOBAL_SHORTCUT = "Alt+Shift+N";

export interface ShortcutStatus {
    configured: string;
    registered: boolean;
    suspended: boolean;
    error: string | null;
    conflict: boolean;
}

export interface KeyEventLike {
    code: string;
    key: string;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
}

export interface CaptureResult {
    kind: "modifiers_only" | "cancel" | "unsupported" | "ready";
    modifiers: string[];
    shortcut?: string;
    error?: string;
}

const MODIFIER_CODES = new Set([
    "ControlLeft",
    "ControlRight",
    "AltLeft",
    "AltRight",
    "ShiftLeft",
    "ShiftRight",
    "MetaLeft",
    "MetaRight",
]);

const CODE_TO_LABEL: Record<string, string> = {
    KeyA: "A",
    KeyB: "B",
    KeyC: "C",
    KeyD: "D",
    KeyE: "E",
    KeyF: "F",
    KeyG: "G",
    KeyH: "H",
    KeyI: "I",
    KeyJ: "J",
    KeyK: "K",
    KeyL: "L",
    KeyM: "M",
    KeyN: "N",
    KeyO: "O",
    KeyP: "P",
    KeyQ: "Q",
    KeyR: "R",
    KeyS: "S",
    KeyT: "T",
    KeyU: "U",
    KeyV: "V",
    KeyW: "W",
    KeyX: "X",
    KeyY: "Y",
    KeyZ: "Z",
    Digit0: "0",
    Digit1: "1",
    Digit2: "2",
    Digit3: "3",
    Digit4: "4",
    Digit5: "5",
    Digit6: "6",
    Digit7: "7",
    Digit8: "8",
    Digit9: "9",
    F1: "F1",
    F2: "F2",
    F3: "F3",
    F4: "F4",
    F5: "F5",
    F6: "F6",
    F7: "F7",
    F8: "F8",
    F9: "F9",
    F10: "F10",
    F11: "F11",
    F12: "F12",
    F13: "F13",
    F14: "F14",
    F15: "F15",
    F16: "F16",
    F17: "F17",
    F18: "F18",
    F19: "F19",
    F20: "F20",
    F21: "F21",
    F22: "F22",
    F23: "F23",
    F24: "F24",
    Space: "Space",
    Enter: "Enter",
    Escape: "Escape",
    Tab: "Tab",
    Backspace: "Backspace",
    Delete: "Delete",
    Insert: "Insert",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backquote: "`",
    Numpad0: "Num0",
    Numpad1: "Num1",
    Numpad2: "Num2",
    Numpad3: "Num3",
    Numpad4: "Num4",
    Numpad5: "Num5",
    Numpad6: "Num6",
    Numpad7: "Num7",
    Numpad8: "Num8",
    Numpad9: "Num9",
};

const RESERVED_SHORTCUTS: Record<string, string> = {
    "Ctrl+Alt+Delete": "Ctrl+Alt+Delete é reservado pelo Windows.",
    "Alt+F4": "Alt+F4 é reservado pelo Windows para fechar janelas.",
    "Alt+Tab": "Alt+Tab é reservado pelo Windows para alternar janelas.",
    "Alt+Shift+Tab": "Alt+Shift+Tab é reservado pelo Windows para alternar janelas.",
    "Ctrl+Shift+Escape": "Ctrl+Shift+Esc é reservado pelo Gerenciador de Tarefas.",
    "Ctrl+Escape": "Ctrl+Esc é reservado pelo Windows (Menu Iniciar).",
    "Alt+Escape": "Alt+Esc é reservado pelo Windows para alternar janelas.",
    "Win+L": "Win+L é reservado pelo Windows.",
    "Win+D": "Win+D é reservado pelo Windows.",
    "Win+E": "Win+E é reservado pelo Windows.",
    "Win+R": "Win+R é reservado pelo Windows.",
    "Win+Tab": "Win+Tab é reservado pelo Windows.",
    "Win+V": "Win+V é reservado pelo Windows.",
    "Shift+Win+S": "Win+Shift+S é reservado pela Ferramenta de Captura do Windows.",
    "Ctrl+C": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
    "Ctrl+V": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
    "Ctrl+X": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
    "Ctrl+Z": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
    "Ctrl+A": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
    "Ctrl+S": "Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.",
};

export function extractModifiers(e: KeyEventLike): string[] {
    const mods: string[] = [];
    if (e.ctrlKey) mods.push("Ctrl");
    if (e.altKey) mods.push("Alt");
    if (e.shiftKey) mods.push("Shift");
    if (e.metaKey) mods.push("Win");
    return mods;
}

export function validateShortcutClient(shortcut: string): { valid: boolean; error?: string } {
    const parts = shortcut
        .split("+")
        .map((p) => p.trim())
        .filter(Boolean);

    if (parts.length < 2) {
        return {
            valid: false,
            error: "Combine com pelo menos um modificador (Ctrl, Alt ou Win).",
        };
    }

    const modifiers = parts.slice(0, -1);
    const hasNonShiftMod = modifiers.some((m) => m === "Ctrl" || m === "Alt" || m === "Win");
    if (!hasNonShiftMod) {
        return {
            valid: false,
            error: "Use Ctrl, Alt ou Win além de Shift para não interferir na digitação.",
        };
    }

    const reservedReason = RESERVED_SHORTCUTS[shortcut];
    if (reservedReason) {
        return {
            valid: false,
            error: reservedReason,
        };
    }

    return { valid: true };
}

export function captureKeyboardEvent(e: KeyEventLike): CaptureResult {
    const modifiers = extractModifiers(e);

    if (e.code === "Escape" && modifiers.length === 0) {
        return { kind: "cancel", modifiers: [] };
    }

    if (MODIFIER_CODES.has(e.code)) {
        return { kind: "modifiers_only", modifiers };
    }

    const keyLabel = CODE_TO_LABEL[e.code];
    if (!keyLabel) {
        return {
            kind: "unsupported",
            modifiers,
            error: `A tecla "${e.key || e.code}" não é suportada para atalhos globais.`,
        };
    }

    if (modifiers.length === 0) {
        return {
            kind: "unsupported",
            modifiers,
            error: "Combine com pelo menos um modificador (Ctrl, Alt ou Win).",
        };
    }

    const shortcut = [...modifiers, keyLabel].join("+");
    const check = validateShortcutClient(shortcut);
    if (!check.valid) {
        return {
            kind: "unsupported",
            modifiers,
            error: check.error,
        };
    }

    return {
        kind: "ready",
        modifiers,
        shortcut,
    };
}

export function formatShortcutParts(shortcut: string): string[] {
    return shortcut
        .split("+")
        .map((part) => part.trim())
        .filter(Boolean);
}

export function formatKeycapLabel(token: string): string {
    switch (token) {
        case "Space":
            return "Espaço";
        case "Up":
            return "↑";
        case "Down":
            return "↓";
        case "Left":
            return "←";
        case "Right":
            return "→";
        default:
            return token;
    }
}
