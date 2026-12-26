pub mod fullscreen;

use crate::settings::MonitorInfo;
use std::sync::{Arc, Mutex, atomic::AtomicBool};
use tauri::{Emitter, PhysicalPosition, WebviewWindow};

const WEBVIEW_TOP_OFFSET_LOGICAL: f64 = 4.0;

#[derive(Debug, Clone, Copy)]
pub struct IslandBounds {
    pub width: f64,
    pub height: f64,
}

impl Default for IslandBounds {
    fn default() -> Self {
        Self {
            width: 104.0,
            height: 24.0,
        }
    }
}

pub struct IslandBoundsState(pub Arc<Mutex<IslandBounds>>);
pub struct UserHiddenState(pub Arc<AtomicBool>);

pub fn list_monitors(window: &WebviewWindow) -> Vec<MonitorInfo> {
    let primary_name = window
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    let monitors = window.available_monitors().unwrap_or_default();
    monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let size = m.size();
            let is_primary = primary_name
                .as_ref()
                .map(|p| m.name() == Some(p))
                .unwrap_or(idx == 0);
            let label = if is_primary {
                format!(
                    "Monitor {} · {}×{} (Principal)",
                    idx + 1,
                    size.width,
                    size.height
                )
            } else {
                format!("Monitor {} · {}×{}", idx + 1, size.width, size.height)
            };
            MonitorInfo {
                index: idx,
                label,
                width: size.width,
                height: size.height,
                is_primary,
            }
        })
        .collect()
}

pub fn position_on_monitor(
    window: &WebviewWindow,
    monitor_index: usize,
    top_margin_logical: f64,
) -> tauri::Result<()> {
    let monitors = window.available_monitors().unwrap_or_default();
    let chosen = monitors
        .get(monitor_index)
        .cloned()
        .or_else(|| window.primary_monitor().ok().flatten());

    let Some(monitor) = chosen else {
        return Ok(());
    };

    let monitor_pos = monitor.position();
    let monitor_size = monitor.size();
    let scale_factor = monitor.scale_factor();
    let window_size = window.outer_size()?;

    let x = monitor_pos.x + (monitor_size.width as i32 - window_size.width as i32) / 2;
    let y = monitor_pos.y + (top_margin_logical.clamp(0.0, 48.0) * scale_factor).round() as i32;

    window.set_position(PhysicalPosition::new(x, y))?;
    Ok(())
}

#[cfg(windows)]
pub fn apply_non_intrusive_styles(window: &WebviewWindow) -> tauri::Result<()> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GWL_EXSTYLE, GetWindowLongPtrW, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_NOZORDER, SetWindowLongPtrW, SetWindowPos, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    let raw_hwnd = window.hwnd()?;
    let hwnd = HWND(raw_hwnd.0);

    unsafe {
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let new_style = ex_style | (WS_EX_NOACTIVATE.0 as isize) | (WS_EX_TOOLWINDOW.0 as isize);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_style);
        let _ = SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn apply_non_intrusive_styles(_window: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(windows)]
pub fn start_click_through_watcher(window: WebviewWindow, bounds_state: Arc<Mutex<IslandBounds>>) {
    use std::thread;
    use std::time::Duration;
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetWindowRect};

    let _ = window.set_ignore_cursor_events(true);

    thread::spawn(move || {
        let raw_hwnd = match window.hwnd() {
            Ok(h) => h,
            Err(_) => return,
        };
        let hwnd = HWND(raw_hwnd.0);
        let mut was_inside = false;

        loop {
            let mut cursor = POINT { x: 0, y: 0 };
            let mut win_rect = RECT::default();

            let ok = unsafe {
                GetCursorPos(&mut cursor).is_ok() && GetWindowRect(hwnd, &mut win_rect).is_ok()
            };

            if ok {
                let scale = window.scale_factor().unwrap_or(1.0);
                let bounds = *bounds_state.lock().unwrap_or_else(|e| e.into_inner());

                let is_dragging =
                    unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
                let eff_w = if is_dragging && bounds.width < 320.0 {
                    340.0
                } else {
                    bounds.width
                };
                let eff_h = if is_dragging && bounds.height < 64.0 {
                    64.0
                } else {
                    bounds.height
                };

                let win_w = win_rect.right - win_rect.left;
                let pill_w = (eff_w * scale).round() as i32;
                let pill_h = (eff_h * scale).round() as i32;
                let top_offset = (WEBVIEW_TOP_OFFSET_LOGICAL * scale).round() as i32;
                let pad = (4.0 * scale).round() as i32;

                let pill_left = win_rect.left + (win_w - pill_w) / 2 - pad;
                let pill_right = pill_left + pill_w + pad * 2;
                let pill_top = win_rect.top + top_offset - pad;
                let pill_bottom = pill_top + pill_h + pad * 2;

                let is_inside = cursor.x >= pill_left
                    && cursor.x <= pill_right
                    && cursor.y >= pill_top
                    && cursor.y <= pill_bottom;

                if is_inside != was_inside {
                    was_inside = is_inside;
                    let _ = window.set_ignore_cursor_events(!is_inside);
                    if !is_inside {
                        let _ = window.emit("island://cursor-outside", ());
                    }
                }
            }

            let sleep_ms = if was_inside { 20 } else { 30 };
            thread::sleep(Duration::from_millis(sleep_ms));
        }
    });
}

#[cfg(not(windows))]
pub fn start_click_through_watcher(
    _window: WebviewWindow,
    _bounds_state: Arc<Mutex<IslandBounds>>,
) {
}
