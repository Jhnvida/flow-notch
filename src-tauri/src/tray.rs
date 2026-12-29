use crate::windows;
use serde::Serialize;
use tauri::{
    AppHandle, Emitter, Manager,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TrayMenuPayload {
    x: f64,
    y: f64,
    in_bounds: bool,
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let mut builder = TrayIconBuilder::with_id("flownotch-tray")
        .tooltip("FlowNotch")
        .on_tray_icon_event(|tray, event| match event {
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } => {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = windows::bring_to_front_for_tray_menu(&win);
                }
                let _ = app.emit("island://open-settings", ());
            }
            TrayIconEvent::Click {
                button: MouseButton::Right,
                button_state: MouseButtonState::Up,
                position,
                ..
            } => {
                let app = tray.app_handle();
                let mut payload = TrayMenuPayload {
                    x: 0.0,
                    y: 0.0,
                    in_bounds: false,
                };

                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = windows::bring_to_front_for_tray_menu(&win);
                    if let (Ok(win_pos), Ok(win_size), Ok(scale)) =
                        (win.outer_position(), win.outer_size(), win.scale_factor())
                    {
                        let rel_x = (position.x - win_pos.x as f64) / scale;
                        let rel_y = (position.y - win_pos.y as f64) / scale;
                        let logical_w = win_size.width as f64 / scale;
                        let logical_h = win_size.height as f64 / scale;
                        let in_bounds = rel_x >= -64.0
                            && rel_x <= logical_w + 64.0
                            && rel_y >= -64.0
                            && rel_y <= logical_h + 120.0;
                        payload = TrayMenuPayload {
                            x: rel_x,
                            y: rel_y,
                            in_bounds,
                        };
                    }
                }

                let _ = app.emit("tray://context-menu", payload);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}
