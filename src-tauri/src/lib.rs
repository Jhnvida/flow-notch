mod commands;
mod media;
mod settings;
mod shelf;
mod shortcuts;
mod tray;
mod windows;

use settings::SettingsState;
use shortcuts::ShortcutManagerState;
use std::sync::{Arc, Mutex, atomic::AtomicBool};
use tauri::Manager;
use tauri_plugin_autostart::MacosLauncher;
use windows::{DraggingState, PillRectsState, ShelfDragOutState, UserHiddenState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let pill_rects_arc = Arc::new(Mutex::new(Vec::new()));
    let pill_rects_for_watcher = Arc::clone(&pill_rects_arc);
    let user_hidden_arc = Arc::new(AtomicBool::new(false));
    let user_hidden_for_fs = Arc::clone(&user_hidden_arc);
    let dragging_arc = Arc::new(AtomicBool::new(false));
    let dragging_for_watcher = Arc::clone(&dragging_arc);
    let shelf_drag_out_arc = Arc::new(AtomicBool::new(false));
    let shelf_drag_out_for_watcher = Arc::clone(&shelf_drag_out_arc);

    shelf::cleanup_temp_dir();

    tauri::Builder::default()
        .manage(PillRectsState(pill_rects_arc))
        .manage(UserHiddenState(user_hidden_arc))
        .manage(DraggingState(dragging_arc))
        .manage(ShelfDragOutState(shelf_drag_out_arc))
        .manage(ShortcutManagerState::default())
        .plugin(tauri_plugin_drag::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    shortcuts::handle_shortcut_event(app, shortcut, event);
                })
                .build(),
        )
        .setup(move |app| {
            let mut loaded_settings = settings::load_settings(app.handle());
            let initial_status =
                shortcuts::register_initial(app.handle(), &loaded_settings.global_shortcut);
            if loaded_settings.global_shortcut != initial_status.configured {
                loaded_settings.global_shortcut = initial_status.configured.clone();
                let _ = settings::save_settings(app.handle(), &loaded_settings);
            }

            let settings_arc = Arc::new(Mutex::new(loaded_settings.clone()));
            let settings_for_fs = Arc::clone(&settings_arc);
            app.manage(SettingsState(settings_arc));

            let media_controller = media::start_smtc_service(app.handle().clone());
            app.manage(media_controller);

            if let Err(err) = tray::setup_tray(app.handle()) {
                eprintln!("Falha ao configurar System Tray: {err}");
            }

            if let Some(main_window) = app.get_webview_window("main") {
                if let Err(err) = windows::position_overlay_on_monitor(
                    &main_window,
                    loaded_settings.monitor_index,
                ) {
                    eprintln!("Falha ao posicionar janela no monitor configurado: {err}");
                }
                if let Err(err) = windows::apply_non_intrusive_styles(&main_window) {
                    eprintln!("Falha ao aplicar estilos Win32 não-intrusivos: {err}");
                }
                if let Err(err) = windows::set_exclude_from_capture(
                    &main_window,
                    loaded_settings.hide_from_capture,
                ) {
                    eprintln!("Falha ao aplicar afinidade de captura Win32: {err}");
                }
                let _ = main_window.show();

                let win_for_dpi = main_window.clone();
                let settings_for_dpi = Arc::clone(&settings_for_fs);
                main_window.on_window_event(move |event| {
                    if let tauri::WindowEvent::ScaleFactorChanged { .. } = event
                        && let Ok(cfg) = settings_for_dpi.lock()
                    {
                        let _ =
                            windows::position_overlay_on_monitor(&win_for_dpi, cfg.monitor_index);
                    }
                });

                windows::start_click_through_watcher(
                    main_window.clone(),
                    pill_rects_for_watcher,
                    dragging_for_watcher,
                    shelf_drag_out_for_watcher,
                );
                windows::fullscreen::start_fullscreen_watcher(
                    main_window,
                    settings_for_fs,
                    user_hidden_for_fs,
                );
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::set_pill_rects,
            commands::pill_set_dragging,
            commands::media_get_state,
            commands::media_play_pause,
            commands::media_next,
            commands::media_previous,
            commands::media_seek,
            commands::media_list_sessions,
            commands::media_select_session,
            commands::audio_adjust_volume,
            commands::audio_toggle_mute,
            commands::mic_get_state,
            commands::mic_toggle_mute,
            commands::shelf_inspect_files,
            commands::shelf_validate_paths,
            commands::shelf_reveal_in_explorer,
            commands::shelf_set_dragging_out,
            commands::shelf_materialize_temp,
            commands::shelf_remove_temp,
            commands::settings_get,
            commands::settings_get_effective_theme,
            commands::settings_list_monitors,
            commands::settings_update,
            commands::shortcut_get_status,
            commands::shortcut_validate,
            commands::shortcut_update,
            commands::shortcut_reset,
            commands::shortcut_suspend,
            commands::shortcut_resume,
            commands::window_set_anchor,
            commands::window_toggle_visibility,
            commands::window_set_keyboard_capture,
            commands::app_quit
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
