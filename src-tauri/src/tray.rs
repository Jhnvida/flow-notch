use crate::settings::{self, SettingsState};
use crate::shortcuts;
use crate::windows::UserHiddenState;
use std::sync::atomic::Ordering;
use tauri::{
    AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};

pub fn open_settings_window(app: &AppHandle) -> tauri::Result<()> {
    if let Some(existing) = app.get_webview_window("settings") {
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }

    let win = WebviewWindowBuilder::new(
        app,
        "settings",
        WebviewUrl::App("index.html?window=settings".into()),
    )
    .title("FlowNotch — Configurações")
    .inner_size(456.0, 584.0)
    .transparent(true)
    .decorations(false)
    .shadow(false)
    .resizable(false)
    .maximizable(false)
    .center()
    .build()?;

    let app_for_close = app.clone();
    win.on_window_event(move |event| {
        if matches!(
            event,
            tauri::WindowEvent::Destroyed | tauri::WindowEvent::CloseRequested { .. }
        ) {
            let _ = shortcuts::resume(&app_for_close);
        }
    });

    Ok(())
}

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let toggle_item = MenuItem::with_id(
        app,
        "toggle_island",
        "Mostrar / Ocultar ilha",
        true,
        None::<&str>,
    )?;
    let theme_smoked = MenuItem::with_id(app, "theme_smoked", "Tema: Escuro", true, None::<&str>)?;
    let theme_crystal = MenuItem::with_id(app, "theme_crystal", "Tema: Claro", true, None::<&str>)?;
    let settings_item =
        MenuItem::with_id(app, "open_settings", "Configurações...", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Sair", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &toggle_item,
            &sep1,
            &theme_smoked,
            &theme_crystal,
            &settings_item,
            &sep2,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("flownotch-tray")
        .tooltip("FlowNotch")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle_island" => {
                if let Some(main) = app.get_webview_window("main") {
                    let hidden_state = app.state::<UserHiddenState>();
                    let currently_hidden = hidden_state.0.load(Ordering::Relaxed);
                    if currently_hidden {
                        hidden_state.0.store(false, Ordering::Relaxed);
                        let _ = main.show();
                    } else {
                        hidden_state.0.store(true, Ordering::Relaxed);
                        let _ = main.hide();
                    }
                }
            }
            "theme_smoked" | "theme_crystal" => {
                let target = if event.id().as_ref() == "theme_crystal" {
                    "crystal"
                } else {
                    "smoked"
                };
                let state = app.state::<SettingsState>();
                let updated = {
                    let mut guard = state.0.lock().unwrap_or_else(|e| e.into_inner());
                    guard.theme = target.to_string();
                    guard.clone()
                };
                let _ = settings::save_settings(app, &updated);
                let effective = settings::resolve_effective_theme(&updated.theme);
                let _ = app.emit("settings://changed", &updated);
                let _ = app.emit("settings://theme-changed", effective);
            }
            "open_settings" => {
                let _ = open_settings_window(app);
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                let _ = open_settings_window(app);
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}
