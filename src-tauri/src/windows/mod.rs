pub mod fullscreen;
pub mod snap;

pub use snap::{AnchorPosition, AnchorState, DraggingState};

use crate::settings::MonitorInfo;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{Emitter, PhysicalPosition, WebviewWindow};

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
    edge_margin_logical: f64,
    anchor: AnchorPosition,
) -> tauri::Result<()> {
    let Some((work, scale_factor)) = snap::get_monitor_work_area(window, monitor_index) else {
        return Ok(());
    };

    let window_size = window.outer_size()?;
    let (x, y) = snap::compute_window_position_for_anchor(
        work,
        window_size.width as i32,
        window_size.height as i32,
        anchor,
        edge_margin_logical,
        scale_factor,
    );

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

#[cfg(windows)]
pub fn set_keyboard_capture(window: &WebviewWindow, enabled: bool) -> tauri::Result<()> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        GWL_EXSTYLE, GetWindowLongPtrW, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_NOZORDER, SetWindowLongPtrW, SetWindowPos, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    let raw_hwnd = window.hwnd()?;
    let hwnd = HWND(raw_hwnd.0);

    unsafe {
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let new_style = if enabled {
            (ex_style & !(WS_EX_NOACTIVATE.0 as isize)) | (WS_EX_TOOLWINDOW.0 as isize)
        } else {
            ex_style | (WS_EX_NOACTIVATE.0 as isize) | (WS_EX_TOOLWINDOW.0 as isize)
        };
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

    if enabled {
        let _ = window.set_focus();
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn set_keyboard_capture(_window: &WebviewWindow, _enabled: bool) -> tauri::Result<()> {
    Ok(())
}

#[cfg(not(windows))]
pub fn apply_non_intrusive_styles(_window: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(windows)]
pub fn start_click_through_watcher(
    window: WebviewWindow,
    bounds_state: Arc<Mutex<IslandBounds>>,
    anchor_state: Arc<Mutex<AnchorPosition>>,
    dragging_state: Arc<AtomicBool>,
) {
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
            if dragging_state.load(Ordering::Relaxed) {
                thread::sleep(Duration::from_millis(24));
                continue;
            }

            let mut cursor = POINT { x: 0, y: 0 };
            let mut win_rect = RECT::default();

            let ok = unsafe {
                GetCursorPos(&mut cursor).is_ok() && GetWindowRect(hwnd, &mut win_rect).is_ok()
            };

            if ok {
                let scale = window.scale_factor().unwrap_or(1.0);
                let bounds = *bounds_state.lock().unwrap_or_else(|e| e.into_inner());
                let anchor = *anchor_state.lock().unwrap_or_else(|e| e.into_inner());

                let is_lbutton =
                    unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
                let eff_w = if is_lbutton && bounds.width < 320.0 {
                    340.0
                } else {
                    bounds.width
                };
                let eff_h = if is_lbutton && bounds.height < 64.0 {
                    64.0
                } else {
                    bounds.height
                };

                let pill_w = (eff_w * scale).round() as i32;
                let pill_h = (eff_h * scale).round() as i32;
                let pad = (6.0 * scale).round() as i32;

                let (pl, pt, pr, pb) = snap::compute_pill_rect_in_window(
                    snap::WorkRect {
                        left: win_rect.left,
                        top: win_rect.top,
                        right: win_rect.right,
                        bottom: win_rect.bottom,
                    },
                    (pill_w, pill_h),
                    anchor,
                    scale,
                );

                let raw_inside = cursor.x >= pl - pad
                    && cursor.x <= pr + pad
                    && cursor.y >= pt - pad
                    && cursor.y <= pb + pad;

                let is_inside = raw_inside || (was_inside && is_lbutton);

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
    _anchor_state: Arc<Mutex<AnchorPosition>>,
    _dragging_state: Arc<AtomicBool>,
) {
}
