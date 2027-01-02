use crate::media::{
    MediaCommand, MediaController, MediaSessionSummary, MediaState,
    volume::{self, MicState, VolumeState},
};
use crate::settings::{self, AppSettings, MAX_OPACITY, MIN_OPACITY, MonitorInfo, SettingsState};
use crate::shelf::{self, ShelfItem};
use crate::shortcuts::{self, ShortcutStatus, ShortcutValidationResult};
use crate::windows::{
    self, AnchorPosition, DraggingState, PillRect, PillRectsState, ShelfDragOutState,
    UserHiddenState,
};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_autostart::ManagerExt;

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
pub fn media_list_sessions(media: State<'_, MediaController>) -> Vec<MediaSessionSummary> {
    media.sessions_snapshot()
}

#[tauri::command]
pub fn media_select_session(
    app_id: String,
    media: State<'_, MediaController>,
) -> Result<(), String> {
    media.send(MediaCommand::SelectSession(app_id))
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
pub fn audio_toggle_mute(media: State<'_, MediaController>) -> Result<VolumeState, String> {
    let snapshot = media.snapshot();
    let app_id = if snapshot.has_session && !snapshot.source_app_id.is_empty() {
        Some(snapshot.source_app_id.as_str())
    } else {
        None
    };
    volume::toggle_media_or_master_mute(app_id)
}

#[tauri::command]
pub fn mic_get_state() -> MicState {
    volume::get_mic_state()
}

#[tauri::command]
pub fn mic_toggle_mute() -> Result<MicState, String> {
    volume::toggle_mic_mute()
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
pub fn shelf_set_dragging_out(app: AppHandle, dragging: bool, state: State<'_, ShelfDragOutState>) {
    state.0.store(dragging, Ordering::Relaxed);
    if dragging && let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.set_ignore_cursor_events(true);
    }
}

#[tauri::command]
pub fn shelf_materialize_temp(
    file_name: String,
    data_base64: String,
) -> Result<String, String> {
    shelf::materialize_temp_file(&file_name, &data_base64)
}

#[tauri::command]
pub fn shelf_remove_temp(path: String) {
    shelf::remove_temp_file(&path);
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
    normalized.opacity = normalized.opacity.clamp(MIN_OPACITY, MAX_OPACITY);
    normalized.global_shortcut = shortcuts::get_status(&app).configured;

    let autostart_result = if normalized.autostart {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    };
    if let Err(err) = autostart_result {
        return Err(format!("Falha ao atualizar inicialização com o Windows: {err}"));
    }

    {
        let mut guard = state
            .0
            .lock()
            .map_err(|_| "Falha ao atualizar preferências".to_string())?;
        *guard = normalized.clone();
    }
    settings::save_settings(&app, &normalized)?;

    if let Some(main_win) = app.get_webview_window("main") {
        let _ = windows::position_overlay_on_monitor(&main_win, normalized.monitor_index);
        let _ = windows::set_exclude_from_capture(&main_win, normalized.hide_from_capture);
    }

    let effective_theme = settings::resolve_effective_theme(&normalized.theme);
    let _ = app.emit("settings://changed", &normalized);
    let _ = app.emit("settings://theme-changed", effective_theme);
    let _ = app.emit("window://anchor-changed", normalized.anchor);

    Ok(normalized)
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
        guard.clone()
    };

    settings::save_settings(&app, &updated)?;

    let _ = app.emit("settings://changed", &updated);
    let _ = app.emit("window://anchor-changed", updated.anchor);
    Ok(updated)
}

#[tauri::command]
pub fn window_toggle_visibility(
    app: AppHandle,
    state: State<'_, UserHiddenState>,
) -> bool {
    let next_hidden = !state.0.load(Ordering::Relaxed);
    state.0.store(next_hidden, Ordering::Relaxed);
    if let Some(main_win) = app.get_webview_window("main") {
        if next_hidden {
            let _ = main_win.hide();
        } else {
            let _ = main_win.show();
        }
    }
    !next_hidden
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
    shelf::cleanup_temp_dir();
    let _ = app.global_shortcut().unregister_all();
    app.exit(0);
}
