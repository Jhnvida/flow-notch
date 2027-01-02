use crate::windows::AnchorPosition;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager};

pub const MIN_OPACITY: f64 = 0.68;
pub const MAX_OPACITY: f64 = 1.0;

fn default_opacity() -> f64 {
    0.86
}

fn default_focus_sound() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    pub theme: String,
    pub monitor_index: usize,
    pub auto_hide_fullscreen: bool,
    pub autostart: bool,
    pub global_shortcut: String,
    pub anchor: AnchorPosition,
    #[serde(default = "default_opacity")]
    pub opacity: f64,
    #[serde(default)]
    pub hide_from_capture: bool,
    #[serde(default = "default_focus_sound")]
    pub focus_sound_enabled: bool,
    #[serde(default)]
    pub focus_pause_media_on_done: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "smoked".to_string(),
            monitor_index: 0,
            auto_hide_fullscreen: true,
            autostart: false,
            global_shortcut: "Alt+Shift+N".to_string(),
            anchor: AnchorPosition::TopCenter,
            opacity: default_opacity(),
            hide_from_capture: false,
            focus_sound_enabled: default_focus_sound(),
            focus_pause_media_on_done: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: usize,
    pub label: String,
    pub width: u32,
    pub height: u32,
    pub is_primary: bool,
}

pub struct SettingsState(pub Arc<Mutex<AppSettings>>);

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    Some(dir.join("settings.json"))
}

pub fn load_settings(app: &AppHandle) -> AppSettings {
    let Some(path) = settings_path(app) else {
        return AppSettings::default();
    };
    match fs::read_to_string(&path) {
        Ok(content) => {
            let mut parsed =
                serde_json::from_str::<AppSettings>(content.trim_start_matches('\u{feff}'))
                    .unwrap_or_default();
            parsed.opacity = parsed.opacity.clamp(MIN_OPACITY, MAX_OPACITY);
            parsed
        }
        Err(_) => AppSettings::default(),
    }
}

pub fn save_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let path = settings_path(app).ok_or_else(|| "Diretório AppData indisponível".to_string())?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Falha ao criar pasta de config: {e}"))?;
    }
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Falha ao serializar config: {e}"))?;
    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, json).map_err(|e| format!("Falha ao gravar settings.json.tmp: {e}"))?;
    fs::rename(&tmp_path, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp_path);
        format!("Falha ao substituir settings.json: {e}")
    })?;
    Ok(())
}

#[cfg(windows)]
pub fn resolve_effective_theme(theme: &str) -> String {
    if theme == "smoked" || theme == "crystal" {
        return theme.to_string();
    }

    use windows::Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW};
    use windows::core::w;

    let mut value: u32 = 0;
    let mut size: u32 = std::mem::size_of::<u32>() as u32;
    let status = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"),
            w!("AppsUseLightTheme"),
            RRF_RT_REG_DWORD,
            None,
            Some(&mut value as *mut u32 as *mut std::ffi::c_void),
            Some(&mut size),
        )
    };

    if status.is_ok() && value == 1 {
        "crystal".to_string()
    } else {
        "smoked".to_string()
    }
}

#[cfg(not(windows))]
pub fn resolve_effective_theme(theme: &str) -> String {
    if theme == "crystal" {
        "crystal".to_string()
    } else {
        "smoked".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persists_and_restores_custom_shortcut_in_json() {
        let dir =
            std::env::temp_dir().join(format!("flownotch-settings-test-{}", std::process::id()));
        let _ = fs::create_dir_all(&dir);
        let path = dir.join("settings.json");

        let custom = AppSettings {
            global_shortcut: "Ctrl+Shift+Space".to_string(),
            opacity: 0.9,
            ..AppSettings::default()
        };

        let json = serde_json::to_string_pretty(&custom).unwrap();
        fs::write(&path, &json).unwrap();

        let reloaded: AppSettings =
            serde_json::from_str(&fs::read_to_string(&path).unwrap()).unwrap();
        assert_eq!(reloaded, custom);
        assert_eq!(reloaded.global_shortcut, "Ctrl+Shift+Space");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn missing_shortcut_and_legacy_fields_load_cleanly() {
        let partial = r#"{ "theme": "crystal", "topMargin": 10.0, "pills": { "media": { "enabled": true, "anchor": "top-left" } } }"#;
        let parsed: AppSettings = serde_json::from_str(partial).unwrap();
        assert_eq!(parsed.theme, "crystal");
        assert_eq!(parsed.global_shortcut, "Alt+Shift+N");
        assert!(parsed.focus_sound_enabled);
    }
}
