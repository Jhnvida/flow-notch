mod commands;
mod media;
mod shelf;
mod tray;
mod windows;

use std::sync::{Arc, Mutex};
use tauri::Manager;
use windows::{IslandBounds, IslandBoundsState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bounds_arc = Arc::new(Mutex::new(IslandBounds::default()));
    let bounds_for_watcher = Arc::clone(&bounds_arc);

    tauri::Builder::default()
        .manage(IslandBoundsState(bounds_arc))
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let media_controller = media::start_smtc_service(app.handle().clone());
            app.manage(media_controller);

            if let Some(main_window) = app.get_webview_window("main") {
                if let Err(err) = windows::position_top_center(&main_window) {
                    eprintln!("Falha ao posicionar janela no topo central: {err}");
                }
                if let Err(err) = windows::apply_non_intrusive_styles(&main_window) {
                    eprintln!("Falha ao aplicar estilos Win32 não-intrusivos: {err}");
                }
                windows::start_click_through_watcher(main_window, bounds_for_watcher);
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
            commands::media_seek
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
