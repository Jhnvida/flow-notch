use crate::settings::{self, SettingsState};
use crate::windows::UserHiddenState;
use serde::Serialize;
use std::sync::{
    Arc, Mutex,
    atomic::Ordering,
};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{
    Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutEvent, ShortcutState,
};

pub const DEFAULT_SHORTCUT: &str = "Alt+Shift+N";
const TRIGGER_DEBOUNCE_MS: u64 = 120;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutStatus {
    pub configured: String,
    pub registered: bool,
    pub suspended: bool,
    pub error: Option<String>,
    pub conflict: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutValidationResult {
    pub valid: bool,
    pub normalized: Option<String>,
    pub error: Option<String>,
    pub code: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ShortcutError {
    InvalidFormat(String),
    MissingModifier(String),
    ShiftOnly(String),
    UnsupportedKey(String),
    ReservedSystem(String),
    Conflict(String),
    OsError(String),
}

impl ShortcutError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::InvalidFormat(_) => "invalid_format",
            Self::MissingModifier(_) => "missing_modifier",
            Self::ShiftOnly(_) => "shift_only",
            Self::UnsupportedKey(_) => "unsupported_key",
            Self::ReservedSystem(_) => "reserved_system",
            Self::Conflict(_) => "conflict",
            Self::OsError(_) => "os_error",
        }
    }

    pub fn message(&self) -> &str {
        match self {
            Self::InvalidFormat(m)
            | Self::MissingModifier(m)
            | Self::ShiftOnly(m)
            | Self::UnsupportedKey(m)
            | Self::ReservedSystem(m)
            | Self::Conflict(m)
            | Self::OsError(m) => m,
        }
    }
}

impl std::fmt::Display for ShortcutError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.message())
    }
}

struct ShortcutInner {
    configured: String,
    active: Option<Shortcut>,
    suspended: bool,
    last_error: Option<String>,
    has_conflict: bool,
    last_triggered: Option<Instant>,
}

impl ShortcutInner {
    fn status(&self) -> ShortcutStatus {
        ShortcutStatus {
            configured: self.configured.clone(),
            registered: self.active.is_some() && !self.suspended,
            suspended: self.suspended,
            error: self.last_error.clone(),
            conflict: self.has_conflict,
        }
    }
}

pub struct ShortcutManagerState(Arc<Mutex<ShortcutInner>>);

impl Default for ShortcutManagerState {
    fn default() -> Self {
        Self(Arc::new(Mutex::new(ShortcutInner {
            configured: DEFAULT_SHORTCUT.to_string(),
            active: None,
            suspended: false,
            last_error: None,
            has_conflict: false,
            last_triggered: None,
        })))
    }
}

fn parse_key_token(token: &str) -> Option<(Code, &'static str)> {
    use Code::*;
    match token.to_uppercase().as_str() {
        "A" | "KEYA" => Some((KeyA, "A")),
        "B" | "KEYB" => Some((KeyB, "B")),
        "C" | "KEYC" => Some((KeyC, "C")),
        "D" | "KEYD" => Some((KeyD, "D")),
        "E" | "KEYE" => Some((KeyE, "E")),
        "F" | "KEYF" => Some((KeyF, "F")),
        "G" | "KEYG" => Some((KeyG, "G")),
        "H" | "KEYH" => Some((KeyH, "H")),
        "I" | "KEYI" => Some((KeyI, "I")),
        "J" | "KEYJ" => Some((KeyJ, "J")),
        "K" | "KEYK" => Some((KeyK, "K")),
        "L" | "KEYL" => Some((KeyL, "L")),
        "M" | "KEYM" => Some((KeyM, "M")),
        "N" | "KEYN" => Some((KeyN, "N")),
        "O" | "KEYO" => Some((KeyO, "O")),
        "P" | "KEYP" => Some((KeyP, "P")),
        "Q" | "KEYQ" => Some((KeyQ, "Q")),
        "R" | "KEYR" => Some((KeyR, "R")),
        "S" | "KEYS" => Some((KeyS, "S")),
        "T" | "KEYT" => Some((KeyT, "T")),
        "U" | "KEYU" => Some((KeyU, "U")),
        "V" | "KEYV" => Some((KeyV, "V")),
        "W" | "KEYW" => Some((KeyW, "W")),
        "X" | "KEYX" => Some((KeyX, "X")),
        "Y" | "KEYY" => Some((KeyY, "Y")),
        "Z" | "KEYZ" => Some((KeyZ, "Z")),
        "0" | "DIGIT0" => Some((Digit0, "0")),
        "1" | "DIGIT1" => Some((Digit1, "1")),
        "2" | "DIGIT2" => Some((Digit2, "2")),
        "3" | "DIGIT3" => Some((Digit3, "3")),
        "4" | "DIGIT4" => Some((Digit4, "4")),
        "5" | "DIGIT5" => Some((Digit5, "5")),
        "6" | "DIGIT6" => Some((Digit6, "6")),
        "7" | "DIGIT7" => Some((Digit7, "7")),
        "8" | "DIGIT8" => Some((Digit8, "8")),
        "9" | "DIGIT9" => Some((Digit9, "9")),
        "F1" => Some((F1, "F1")),
        "F2" => Some((F2, "F2")),
        "F3" => Some((F3, "F3")),
        "F4" => Some((F4, "F4")),
        "F5" => Some((F5, "F5")),
        "F6" => Some((F6, "F6")),
        "F7" => Some((F7, "F7")),
        "F8" => Some((F8, "F8")),
        "F9" => Some((F9, "F9")),
        "F10" => Some((F10, "F10")),
        "F11" => Some((F11, "F11")),
        "F12" => Some((F12, "F12")),
        "F13" => Some((F13, "F13")),
        "F14" => Some((F14, "F14")),
        "F15" => Some((F15, "F15")),
        "F16" => Some((F16, "F16")),
        "F17" => Some((F17, "F17")),
        "F18" => Some((F18, "F18")),
        "F19" => Some((F19, "F19")),
        "F20" => Some((F20, "F20")),
        "F21" => Some((F21, "F21")),
        "F22" => Some((F22, "F22")),
        "F23" => Some((F23, "F23")),
        "F24" => Some((F24, "F24")),
        "SPACE" => Some((Space, "Space")),
        "ENTER" => Some((Enter, "Enter")),
        "ESCAPE" | "ESC" => Some((Escape, "Escape")),
        "TAB" => Some((Tab, "Tab")),
        "BACKSPACE" => Some((Backspace, "Backspace")),
        "DELETE" | "DEL" => Some((Delete, "Delete")),
        "INSERT" | "INS" => Some((Insert, "Insert")),
        "HOME" => Some((Home, "Home")),
        "END" => Some((End, "End")),
        "PAGEUP" | "PGUP" => Some((PageUp, "PageUp")),
        "PAGEDOWN" | "PGDN" => Some((PageDown, "PageDown")),
        "UP" | "ARROWUP" => Some((ArrowUp, "Up")),
        "DOWN" | "ARROWDOWN" => Some((ArrowDown, "Down")),
        "LEFT" | "ARROWLEFT" => Some((ArrowLeft, "Left")),
        "RIGHT" | "ARROWRIGHT" => Some((ArrowRight, "Right")),
        "MINUS" | "-" => Some((Minus, "-")),
        "EQUAL" | "=" => Some((Equal, "=")),
        "BRACKETLEFT" | "[" => Some((BracketLeft, "[")),
        "BRACKETRIGHT" | "]" => Some((BracketRight, "]")),
        "BACKSLASH" | "\\" => Some((Backslash, "\\")),
        "SEMICOLON" | ";" => Some((Semicolon, ";")),
        "QUOTE" | "'" => Some((Quote, "'")),
        "COMMA" | "," => Some((Comma, ",")),
        "PERIOD" | "." => Some((Period, ".")),
        "SLASH" | "/" => Some((Slash, "/")),
        "BACKQUOTE" | "`" => Some((Backquote, "`")),
        "NUMPAD0" | "NUM0" => Some((Numpad0, "Num0")),
        "NUMPAD1" | "NUM1" => Some((Numpad1, "Num1")),
        "NUMPAD2" | "NUM2" => Some((Numpad2, "Num2")),
        "NUMPAD3" | "NUM3" => Some((Numpad3, "Num3")),
        "NUMPAD4" | "NUM4" => Some((Numpad4, "Num4")),
        "NUMPAD5" | "NUM5" => Some((Numpad5, "Num5")),
        "NUMPAD6" | "NUM6" => Some((Numpad6, "Num6")),
        "NUMPAD7" | "NUM7" => Some((Numpad7, "Num7")),
        "NUMPAD8" | "NUM8" => Some((Numpad8, "Num8")),
        "NUMPAD9" | "NUM9" => Some((Numpad9, "Num9")),
        _ => None,
    }
}

fn is_reserved_system_shortcut(mods: Modifiers, key: Code) -> Option<&'static str> {
    use Code::*;
    let ctrl = mods.contains(Modifiers::CONTROL);
    let alt = mods.contains(Modifiers::ALT);
    let shift = mods.contains(Modifiers::SHIFT);
    let win = mods.contains(Modifiers::SUPER);

    if ctrl && alt && !shift && !win && key == Delete {
        return Some("Ctrl+Alt+Delete é reservado pelo Windows.");
    }
    if alt && !ctrl && !shift && !win && key == F4 {
        return Some("Alt+F4 é reservado pelo Windows para fechar janelas.");
    }
    if alt && !ctrl && !win && key == Tab {
        return Some("Alt+Tab é reservado pelo Windows para alternar janelas.");
    }
    if ctrl && shift && !alt && !win && key == Escape {
        return Some("Ctrl+Shift+Esc é reservado pelo Gerenciador de Tarefas.");
    }
    if (ctrl || alt) && !shift && !win && key == Escape {
        return Some("Essa combinação com Esc é reservada pelo Windows.");
    }
    if win && !ctrl && !alt && !shift && matches!(key, KeyL | KeyD | KeyE | KeyR | Tab | KeyV) {
        return Some("Essa combinação com a tecla Win é reservada pelo Windows.");
    }
    if win && shift && !ctrl && !alt && key == KeyS {
        return Some("Win+Shift+S é reservado pela Ferramenta de Captura do Windows.");
    }
    if ctrl
        && !alt
        && !shift
        && !win
        && matches!(key, KeyC | KeyV | KeyX | KeyZ | KeyA | KeyS)
    {
        return Some("Atalhos essenciais de edição (Ctrl+C/V/X/Z/A/S) não podem ser sobrescritos globalmente.");
    }
    None
}

fn format_canonical(mods: Modifiers, key_label: &str) -> String {
    let mut parts = Vec::with_capacity(5);
    if mods.contains(Modifiers::CONTROL) {
        parts.push("Ctrl");
    }
    if mods.contains(Modifiers::ALT) {
        parts.push("Alt");
    }
    if mods.contains(Modifiers::SHIFT) {
        parts.push("Shift");
    }
    if mods.contains(Modifiers::SUPER) {
        parts.push("Win");
    }
    parts.push(key_label);
    parts.join("+")
}

pub fn normalize_and_validate(input: &str) -> Result<(String, Shortcut), ShortcutError> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err(ShortcutError::InvalidFormat(
            "Informe uma combinação de teclas válida.".to_string(),
        ));
    }

    let mut mods = Modifiers::empty();
    let mut main_key: Option<(Code, &'static str)> = None;

    for raw in trimmed.split('+') {
        let token = raw.trim();
        if token.is_empty() {
            return Err(ShortcutError::InvalidFormat(
                "Formato de atalho inválido.".to_string(),
            ));
        }

        match token.to_uppercase().as_str() {
            "CTRL" | "CONTROL" | "CMDORCTRL" | "COMMANDORCONTROL" | "COMMANDORCTRL" => {
                mods |= Modifiers::CONTROL;
            }
            "ALT" | "OPTION" => {
                mods |= Modifiers::ALT;
            }
            "SHIFT" => {
                mods |= Modifiers::SHIFT;
            }
            "WIN" | "SUPER" | "META" | "CMD" | "COMMAND" => {
                mods |= Modifiers::SUPER;
            }
            _ => {
                if main_key.is_some() {
                    return Err(ShortcutError::InvalidFormat(
                        "Use apenas uma tecla principal combinada com modificadores.".to_string(),
                    ));
                }
                let parsed = parse_key_token(token).ok_or_else(|| {
                    ShortcutError::UnsupportedKey(format!(
                        "A tecla \"{token}\" não é suportada para atalhos globais."
                    ))
                })?;
                main_key = Some(parsed);
            }
        }
    }

    let Some((code, label)) = main_key else {
        return Err(ShortcutError::InvalidFormat(
            "Inclua uma tecla principal além dos modificadores.".to_string(),
        ));
    };

    if mods.is_empty() {
        return Err(ShortcutError::MissingModifier(
            "Combine com pelo menos um modificador (Ctrl, Alt ou Win).".to_string(),
        ));
    }

    let has_non_shift_mod = mods.intersects(Modifiers::CONTROL | Modifiers::ALT | Modifiers::SUPER);
    if !has_non_shift_mod {
        return Err(ShortcutError::ShiftOnly(
            "Use Ctrl, Alt ou Win além de Shift para não interferir na digitação.".to_string(),
        ));
    }

    if let Some(reason) = is_reserved_system_shortcut(mods, code) {
        return Err(ShortcutError::ReservedSystem(reason.to_string()));
    }

    let canonical = format_canonical(mods, label);
    let shortcut = Shortcut::new(Some(mods), code);
    Ok((canonical, shortcut))
}

pub fn validate_shortcut(input: &str) -> ShortcutValidationResult {
    match normalize_and_validate(input) {
        Ok((normalized, _)) => ShortcutValidationResult {
            valid: true,
            normalized: Some(normalized),
            error: None,
            code: None,
        },
        Err(err) => ShortcutValidationResult {
            valid: false,
            normalized: None,
            error: Some(err.message().to_string()),
            code: Some(err.code().to_string()),
        },
    }
}

fn classify_register_error(err: &tauri_plugin_global_shortcut::Error, label: &str) -> ShortcutError {
    let raw = err.to_string();
    let lower = raw.to_lowercase();
    if lower.contains("already registered")
        || lower.contains("1409")
        || lower.contains("hotkeyalreadyregistered")
    {
        ShortcutError::Conflict(format!(
            "O atalho {label} já está em uso por outro aplicativo ou pelo Windows."
        ))
    } else {
        ShortcutError::OsError(format!(
            "Não foi possível registrar o atalho {label} no sistema: {raw}"
        ))
    }
}

pub fn register_initial(app: &AppHandle, configured: &str) -> ShortcutStatus {
    let (canonical, shortcut) = match normalize_and_validate(configured) {
        Ok(parsed) => parsed,
        Err(err) => {
            eprintln!(
                "Atalho salvo inválido ({configured}): {err}. Restaurando padrão {DEFAULT_SHORTCUT}."
            );
            normalize_and_validate(DEFAULT_SHORTCUT)
                .expect("DEFAULT_SHORTCUT deve ser sempre válido")
        }
    };

    let state = app.state::<ShortcutManagerState>();
    let reg_result = app.global_shortcut().register(shortcut);

    let status = {
        let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        guard.configured = canonical.clone();
        guard.suspended = false;
        match reg_result {
            Ok(()) => {
                guard.active = Some(shortcut);
                guard.last_error = None;
                guard.has_conflict = false;
            }
            Err(err) => {
                let classified = classify_register_error(&err, &canonical);
                eprintln!("Falha ao registrar atalho global {canonical}: {classified}");
                guard.active = None;
                guard.has_conflict = matches!(classified, ShortcutError::Conflict(_));
                guard.last_error = Some(classified.message().to_string());
            }
        }
        guard.status()
    };

    let _ = app.emit("shortcut://status-changed", &status);
    status
}

pub fn get_status(app: &AppHandle) -> ShortcutStatus {
    let state = app.state::<ShortcutManagerState>();
    let guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
    guard.status()
}

pub fn suspend(app: &AppHandle) -> ShortcutStatus {
    let state = app.state::<ShortcutManagerState>();
    let prev_active = {
        let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        guard.suspended = true;
        guard.active.take()
    };

    if let Some(active) = prev_active {
        let _ = app.global_shortcut().unregister(active);
    }

    let status = get_status(app);
    let _ = app.emit("shortcut://status-changed", &status);
    status
}

pub fn resume(app: &AppHandle) -> ShortcutStatus {
    let state = app.state::<ShortcutManagerState>();
    let configured = {
        let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        if !guard.suspended {
            return guard.status();
        }
        guard.suspended = false;
        guard.configured.clone()
    };

    if let Ok((canonical, shortcut)) = normalize_and_validate(&configured) {
        let reg_result = app.global_shortcut().register(shortcut);
        let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        match reg_result {
            Ok(()) => {
                guard.active = Some(shortcut);
                guard.last_error = None;
                guard.has_conflict = false;
            }
            Err(err) => {
                let classified = classify_register_error(&err, &canonical);
                guard.active = None;
                guard.has_conflict = matches!(classified, ShortcutError::Conflict(_));
                guard.last_error = Some(classified.message().to_string());
            }
        }
    }

    let status = get_status(app);
    let _ = app.emit("shortcut://status-changed", &status);
    status
}

pub fn update_shortcut(app: &AppHandle, raw_shortcut: &str) -> Result<ShortcutStatus, ShortcutError> {
    let (canonical, next_shortcut) = normalize_and_validate(raw_shortcut)?;

    let state = app.state::<ShortcutManagerState>();
    let (prev_configured, prev_active, was_suspended) = {
        let guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        (guard.configured.clone(), guard.active, guard.suspended)
    };

    if let Some(prev) = prev_active {
        let _ = app.global_shortcut().unregister(prev);
    }

    match app.global_shortcut().register(next_shortcut) {
        Ok(()) => {
            let status = {
                let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
                guard.configured = canonical.clone();
                guard.active = Some(next_shortcut);
                guard.suspended = false;
                guard.last_error = None;
                guard.has_conflict = false;
                guard.status()
            };

            let updated_settings = {
                let settings_state = app.state::<SettingsState>();
                let mut guard = settings_state
                    .0
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                guard.global_shortcut = canonical;
                guard.clone()
            };
            if let Err(err) = settings::save_settings(app, &updated_settings) {
                eprintln!("Falha ao persistir atalho em settings.json: {err}");
            }

            let _ = app.emit("settings://changed", &updated_settings);
            let _ = app.emit("shortcut://status-changed", &status);
            Ok(status)
        }
        Err(err) => {
            let classified = classify_register_error(&err, &canonical);

            let restored = if !was_suspended {
                normalize_and_validate(&prev_configured)
                    .ok()
                    .and_then(|(_, prev_sc)| {
                        app.global_shortcut().register(prev_sc).ok().map(|_| prev_sc)
                    })
            } else {
                None
            };

            let status = {
                let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
                guard.active = restored;
                if was_suspended {
                    guard.suspended = true;
                }
                if restored.is_none() && !was_suspended {
                    guard.last_error = Some(classified.message().to_string());
                    guard.has_conflict = matches!(classified, ShortcutError::Conflict(_));
                }
                guard.status()
            };
            let _ = app.emit("shortcut://status-changed", &status);

            Err(classified)
        }
    }
}

pub fn reset_shortcut(app: &AppHandle) -> Result<ShortcutStatus, ShortcutError> {
    update_shortcut(app, DEFAULT_SHORTCUT)
}

pub fn handle_shortcut_event(app: &AppHandle, shortcut: &Shortcut, event: ShortcutEvent) {
    if event.state() != ShortcutState::Pressed {
        return;
    }

    let state = app.state::<ShortcutManagerState>();
    let should_trigger = {
        let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
        if guard.suspended {
            false
        } else if guard.active.as_ref() == Some(shortcut) {
            let now = Instant::now();
            let debounced = guard
                .last_triggered
                .map(|prev| now.duration_since(prev) < Duration::from_millis(TRIGGER_DEBOUNCE_MS))
                .unwrap_or(false);
            if debounced {
                false
            } else {
                guard.last_triggered = Some(now);
                true
            }
        } else {
            false
        }
    };

    if !should_trigger {
        return;
    }

    let hidden_state = app.state::<UserHiddenState>();
    if hidden_state.0.load(Ordering::Relaxed) {
        hidden_state.0.store(false, Ordering::Relaxed);
        if let Some(main) = app.get_webview_window("main") {
            let _ = main.show();
        }
    }

    let _ = app.emit_to("main", "island://toggle-expand", ());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_default_shortcut() {
        let (canonical, sc) = normalize_and_validate(DEFAULT_SHORTCUT).unwrap();
        assert_eq!(canonical, "Alt+Shift+N");
        assert_eq!(
            sc,
            Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyN)
        );
    }

    #[test]
    fn normalizes_modifier_order_and_aliases() {
        let (canonical, sc) = normalize_and_validate("shift + alt + KeyN").unwrap();
        assert_eq!(canonical, "Alt+Shift+N");
        assert_eq!(
            sc,
            Shortcut::new(Some(Modifiers::ALT | Modifiers::SHIFT), Code::KeyN)
        );

        let (canonical2, _) = normalize_and_validate("control+option+space").unwrap();
        assert_eq!(canonical2, "Ctrl+Alt+Space");

        let (canonical3, _) = normalize_and_validate("super+shift+f12").unwrap();
        assert_eq!(canonical3, "Shift+Win+F12");
    }

    #[test]
    fn rejects_empty_and_modifier_only_shortcuts() {
        assert!(matches!(
            normalize_and_validate(""),
            Err(ShortcutError::InvalidFormat(_))
        ));
        assert!(matches!(
            normalize_and_validate("Ctrl+Alt"),
            Err(ShortcutError::InvalidFormat(_))
        ));
        assert!(matches!(
            normalize_and_validate("Alt++N"),
            Err(ShortcutError::InvalidFormat(_))
        ));
        assert!(matches!(
            normalize_and_validate("Ctrl+A+B"),
            Err(ShortcutError::InvalidFormat(_))
        ));
    }

    #[test]
    fn rejects_missing_modifier_and_shift_only() {
        assert!(matches!(
            normalize_and_validate("N"),
            Err(ShortcutError::MissingModifier(_))
        ));
        assert!(matches!(
            normalize_and_validate("F9"),
            Err(ShortcutError::MissingModifier(_))
        ));
        assert!(matches!(
            normalize_and_validate("Shift+N"),
            Err(ShortcutError::ShiftOnly(_))
        ));
        assert!(matches!(
            normalize_and_validate("Shift+1"),
            Err(ShortcutError::ShiftOnly(_))
        ));
    }

    #[test]
    fn rejects_unsupported_keys() {
        assert!(matches!(
            normalize_and_validate("Ctrl+Alt+UnknownKey"),
            Err(ShortcutError::UnsupportedKey(_))
        ));
    }

    #[test]
    fn rejects_reserved_windows_shortcuts() {
        for reserved in [
            "Ctrl+Alt+Delete",
            "Alt+F4",
            "Alt+Tab",
            "Alt+Shift+Tab",
            "Ctrl+Shift+Escape",
            "Win+L",
            "Win+D",
            "Win+Shift+S",
            "Ctrl+C",
            "Ctrl+V",
            "Ctrl+X",
            "Ctrl+Z",
            "Ctrl+A",
            "Ctrl+S",
        ] {
            assert!(
                matches!(
                    normalize_and_validate(reserved),
                    Err(ShortcutError::ReservedSystem(_))
                ),
                "Expected {reserved} to be rejected as reserved system shortcut"
            );
        }
    }

    #[test]
    fn allows_safe_custom_combinations() {
        for valid in [
            "Ctrl+Shift+Space",
            "Ctrl+Alt+N",
            "Alt+Space",
            "Ctrl+Shift+F",
            "Ctrl+Alt+1",
            "Alt+F10",
            "Ctrl+Win+K",
        ] {
            let res = validate_shortcut(valid);
            assert!(res.valid, "Expected {valid} to be valid, got: {:?}", res.error);
        }
    }

    #[test]
    fn supports_arrows_and_punctuation_keys() {
        let (c1, _) = normalize_and_validate("Ctrl+Alt+ArrowUp").unwrap();
        assert_eq!(c1, "Ctrl+Alt+Up");

        let (c2, _) = normalize_and_validate("Ctrl+Alt+Backquote").unwrap();
        assert_eq!(c2, "Ctrl+Alt+`");

        let (c3, _) = normalize_and_validate("Alt+Shift+Numpad5").unwrap();
        assert_eq!(c3, "Alt+Shift+Num5");
    }

    #[cfg(windows)]
    #[test]
    fn win32_register_conflict_and_unregister_lifecycle() {
        use windows::Win32::Foundation::{ERROR_HOTKEY_ALREADY_REGISTERED, GetLastError, HWND};
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            HOT_KEY_MODIFIERS, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT, MOD_SHIFT, RegisterHotKey,
            UnregisterHotKey,
        };

        let mods = HOT_KEY_MODIFIERS(MOD_CONTROL.0 | MOD_ALT.0 | MOD_SHIFT.0 | MOD_NOREPEAT.0);
        let vk_f11: u32 = 0x7A;

        unsafe {
            assert!(
                RegisterHotKey(HWND::default(), 0x5101, mods, vk_f11).is_ok(),
                "First RegisterHotKey should succeed"
            );

            let second = RegisterHotKey(HWND::default(), 0x5102, mods, vk_f11);
            assert!(second.is_err(), "Duplicate RegisterHotKey must fail");
            assert_eq!(GetLastError(), ERROR_HOTKEY_ALREADY_REGISTERED);

            assert!(
                UnregisterHotKey(HWND::default(), 0x5101).is_ok(),
                "UnregisterHotKey should succeed"
            );

            assert!(
                RegisterHotKey(HWND::default(), 0x5103, mods, vk_f11).is_ok(),
                "Re-registering after unregister should succeed"
            );
            let _ = UnregisterHotKey(HWND::default(), 0x5103);
        }
    }
}
