mod commands;
mod media;
mod settings;
mod shelf;
mod tray;
mod windows;

use settings::SettingsState;
use std::sync::{Arc, Mutex, atomic::AtomicBool};
use tauri::{Emitter, Manager};
use tauri_plugin_autostart::MacosLauncher;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use windows::{IslandBounds, IslandBoundsState, UserHiddenState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bounds_arc = Arc::new(Mutex::new(IslandBounds::default()));
    let bounds_for_watcher = Arc::clone(&bounds_arc);
    let user_hidden_arc = Arc::new(AtomicBool::new(false));
    let user_hidden_for_fs = Arc::clone(&user_hidden_arc);

    tauri::Builder::default()
        .manage(IslandBoundsState(bounds_arc))
        .manage(UserHiddenState(user_hidden_arc))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_drag::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(move |app| {
            let loaded_settings = settings::load_settings(app.handle());
            let settings_arc = Arc::new(Mutex::new(loaded_settings.clone()));
            let settings_for_fs = Arc::clone(&settings_arc);
            app.manage(SettingsState(settings_arc));

            let media_controller = media::start_smtc_service(app.handle().clone());
            app.manage(media_controller);

            if let Err(err) = tray::setup_tray(app.handle()) {
                eprintln!("Falha ao configurar System Tray: {err}");
            }

            let shortcut_str = loaded_settings.global_shortcut.clone();
            let app_for_shortcut = app.handle().clone();
            if let Err(err) = app.global_shortcut().on_shortcut(
                shortcut_str.as_str(),
                move |_app, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        let _ = app_for_shortcut.emit("island://toggle-expand", ());
                    }
                },
            ) {
                eprintln!("Falha ao registrar atalho global ({shortcut_str}): {err}");
            }

            if let Some(main_window) = app.get_webview_window("main") {
                if let Err(err) = windows::position_on_monitor(
                    &main_window,
                    loaded_settings.monitor_index,
                    loaded_settings.top_margin,
                ) {
                    eprintln!("Falha ao posicionar janela no monitor configurado: {err}");
                }
                if let Err(err) = windows::apply_non_intrusive_styles(&main_window) {
                    eprintln!("Falha ao aplicar estilos Win32 não-intrusivos: {err}");
                }
                windows::start_click_through_watcher(main_window.clone(), bounds_for_watcher);
                windows::fullscreen::start_fullscreen_watcher(
                    main_window,
                    settings_for_fs,
                    user_hidden_for_fs,
                );
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::ping,
            commands::set_island_bounds,
            commands::media_get_state,
            commands::media_play_pause,
            commands::media_next,
            commands::media_previous,
            commands::media_seek,
            commands::shelf_inspect_files,
            commands::shelf_validate_paths,
            commands::shelf_reveal_in_explorer,
            commands::settings_get,
            commands::settings_get_effective_theme,
            commands::settings_list_monitors,
            commands::settings_update
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
