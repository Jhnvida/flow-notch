use crate::agent::{self, AgentHookStatus, AgentState, AgentStatePayload};
use crate::media::{
    MediaCommand, MediaController, MediaState,
    volume::{self, VolumeState},
};
use crate::settings::{self, AppSettings, MonitorInfo, SettingsState};
use crate::shelf::{self, ShelfItem};
use crate::shortcuts::{self, ShortcutStatus, ShortcutValidationResult};
use crate::windows::{
    self, AnchorPosition, AnchorState, DraggingState, IslandBoundsState, PillRect, PillRectsState,
};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

#[tauri::command]
pub fn ping() -> &'static str {
    "pong"
}

#[tauri::command]
pub fn set_island_bounds(
    width: f64,
    height: f64,
    state: State<'_, IslandBoundsState>,
) -> Result<(), String> {
    let mut bounds = state
        .0
        .lock()
        .map_err(|_| "Falha ao acessar estado de dimensões da ilha".to_string())?;
    bounds.width = width.clamp(16.0, 440.0);
    bounds.height = height.clamp(16.0, 320.0);
    Ok(())
}

#[tauri::command]
pub fn media_get_state(media: State<'_, MediaController>) -> MediaState {
    media.snapshot()
}

#[tauri::command]
pub fn media_play_pause(media: State<'_, MediaController>) -> Result<(), String> {
    media.send(MediaCommand::PlayPause)
}

#[tauri::command]
pub fn media_next(media: State<'_, MediaController>) -> Result<(), String> {
    media.send(MediaCommand::Next)
}

#[tauri::command]
pub fn media_previous(media: State<'_, MediaController>) -> Result<(), String> {
    media.send(MediaCommand::Previous)
}

#[tauri::command]
pub fn media_seek(position_secs: f64, media: State<'_, MediaController>) -> Result<(), String> {
    media.send(MediaCommand::Seek(position_secs))
}

#[tauri::command]
pub fn audio_get_volume() -> Result<VolumeState, String> {
    volume::get_master_volume()
}

#[tauri::command]
pub fn audio_adjust_volume(
    delta: f32,
    media: State<'_, MediaController>,
) -> Result<VolumeState, String> {
    let snapshot = media.snapshot();
    let app_id = if snapshot.has_session && !snapshot.source_app_id.is_empty() {
        Some(snapshot.source_app_id.as_str())
    } else {
        None
    };
    volume::adjust_media_or_master_volume(app_id, delta)
}

#[tauri::command]
pub fn agent_get_state(state: State<'_, AgentState>) -> AgentStatePayload {
    agent::get_state_snapshot(&state)
}

#[tauri::command]
pub fn agent_clear_sessions(app: AppHandle, state: State<'_, AgentState>) {
    agent::clear_sessions(&app, &state);
}

#[tauri::command]
pub fn agent_get_hook_status() -> AgentHookStatus {
    agent::get_hook_status()
}

#[tauri::command]
pub fn agent_set_hooks_enabled(app: AppHandle, enabled: bool) -> Result<AgentHookStatus, String> {
    if enabled {
        agent::install_hooks(&app)
    } else {
        agent::uninstall_hooks()
    }
}

#[tauri::command]
pub fn shelf_inspect_files(paths: Vec<String>) -> Vec<ShelfItem> {
    shelf::inspect_files(paths)
}

#[tauri::command]
pub fn shelf_validate_paths(paths: Vec<String>) -> Vec<String> {
    shelf::filter_existing_paths(paths)
}

#[tauri::command]
pub fn shelf_reveal_in_explorer(path: String) -> Result<(), String> {
    shelf::reveal_in_explorer(&path)
}

#[tauri::command]
pub fn settings_get(app: AppHandle, state: State<'_, SettingsState>) -> AppSettings {
    let mut current = state.0.lock().map(|s| s.clone()).unwrap_or_default();

    if let Ok(enabled) = app.autolaunch().is_enabled() {
        current.autostart = enabled;
    }

    current
}

#[tauri::command]
pub fn settings_get_effective_theme(state: State<'_, SettingsState>) -> String {
    let theme = state
        .0
        .lock()
        .map(|s| s.theme.clone())
        .unwrap_or_else(|_| "smoked".to_string());
    settings::resolve_effective_theme(&theme)
}

#[tauri::command]
pub fn settings_list_monitors(app: AppHandle) -> Vec<MonitorInfo> {
    match app.get_webview_window("main") {
        Some(win) => windows::list_monitors(&win),
        None => Vec::new(),
    }
}

#[tauri::command]
pub fn settings_update(
    app: AppHandle,
    new_settings: AppSettings,
    state: State<'_, SettingsState>,
) -> Result<AppSettings, String> {
    let mut normalized = new_settings;
    normalized.top_margin = normalized.top_margin.clamp(0.0, 48.0);
    normalized.opacity = normalized.opacity.clamp(0.45, 1.0);
    normalized.global_shortcut = shortcuts::get_status(&app).configured;

    if normalized.autostart {
        let _ = app.autolaunch().enable();
    } else {
        let _ = app.autolaunch().disable();
    }

    {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "Falha ao atualizar preferências".to_string())?;
        *guard = normalized.clone();
    }
    settings::save_settings(&app, &normalized)?;

    if let Ok(mut anchor_guard) = app.state::<AnchorState>().0.lock() {
        *anchor_guard = normalized.anchor;
    }

    if let Some(main_win) = app.get_webview_window("main") {
        let _ = windows::position_on_monitor(
            &main_win,
            normalized.monitor_index,
            normalized.top_margin,
            normalized.anchor,
        );
        let _ = windows::set_exclude_from_capture(&main_win, normalized.hide_from_capture);
    }

    let effective_theme = settings::resolve_effective_theme(&normalized.theme);
    let _ = app.emit("settings://changed", &normalized);
    let _ = app.emit("settings://theme-changed", effective_theme);
    let _ = app.emit("window://anchor-changed", normalized.anchor);

    Ok(normalized)
}

#[tauri::command]
pub async fn window_drag_start(app: AppHandle) -> Result<(), String> {
    windows::snap::start_magnetic_drag(app)
}

#[tauri::command]
pub fn window_set_anchor(
    app: AppHandle,
    anchor: AnchorPosition,
    state: State<'_, SettingsState>,
) -> Result<AppSettings, String> {
    let updated = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "Falha ao atualizar âncora".to_string())?;
        guard.anchor = anchor;
        guard.pills.media.anchor = anchor;
        guard.clone()
    };

    if let Ok(mut anchor_guard) = app.state::<AnchorState>().0.lock() {
        *anchor_guard = anchor;
    }

    settings::save_settings(&app, &updated)?;

    let _ = app.emit("settings://changed", &updated);
    let _ = app.emit("window://anchor-changed", updated.anchor);
    Ok(updated)
}

#[tauri::command]
pub fn shortcut_get_status(app: AppHandle) -> ShortcutStatus {
    shortcuts::get_status(&app)
}

#[tauri::command]
pub fn shortcut_validate(shortcut: String) -> ShortcutValidationResult {
    shortcuts::validate_shortcut(&shortcut)
}

#[tauri::command]
pub async fn shortcut_update(app: AppHandle, shortcut: String) -> Result<ShortcutStatus, String> {
    shortcuts::update_shortcut(&app, &shortcut).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn shortcut_reset(app: AppHandle) -> Result<ShortcutStatus, String> {
    shortcuts::reset_shortcut(&app).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn shortcut_suspend(app: AppHandle) -> ShortcutStatus {
    shortcuts::suspend(&app)
}

#[tauri::command]
pub async fn shortcut_resume(app: AppHandle) -> ShortcutStatus {
    shortcuts::resume(&app)
}

#[tauri::command]
pub fn set_pill_rects(
    rects: Vec<PillRect>,
    state: State<'_, PillRectsState>,
) -> Result<(), String> {
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Falha ao atualizar retângulos das pílulas".to_string())?;
    *guard = rects;
    Ok(())
}

#[tauri::command]
pub fn pill_set_dragging(dragging: bool, state: State<'_, DraggingState>) {
    state.0.store(dragging, Ordering::Relaxed);
}

#[tauri::command]
pub fn pill_set_anchor(
    app: AppHandle,
    pill_id: String,
    anchor: AnchorPosition,
    state: State<'_, SettingsState>,
) -> Result<AppSettings, String> {
    let updated = {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "Falha ao atualizar âncora da pílula".to_string())?;
        match pill_id.as_str() {
            "media" => {
                guard.pills.media.anchor = anchor;
                guard.anchor = anchor;
            }
            "shelf" => guard.pills.shelf.anchor = anchor,
            "focus" => guard.pills.focus.anchor = anchor,
            _ => return Err(format!("Pílula desconhecida: {pill_id}")),
        }
        guard.clone()
    };

    settings::save_settings(&app, &updated)?;
    let _ = app.emit("settings://changed", &updated);
    Ok(updated)
}

#[tauri::command]
pub fn window_set_keyboard_capture(app: AppHandle, enabled: bool) -> Result<(), String> {
    if let Some(main_win) = app.get_webview_window("main") {
        windows::set_keyboard_capture(&main_win, enabled)
            .map_err(|e| format!("Falha ao alternar captura de teclado: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn app_quit(app: AppHandle) {
    use tauri_plugin_global_shortcut::GlobalShortcutExt;
    let _ = app.global_shortcut().unregister_all();
    app.exit(0);
}
