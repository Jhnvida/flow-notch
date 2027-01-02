pub mod fullscreen;
pub mod monitor;

pub use monitor::{AnchorPosition, DraggingState};

use crate::settings::MonitorInfo;
use serde::{Deserialize, Serialize};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{Emitter, PhysicalPosition, PhysicalSize, WebviewWindow};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PillRect {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

pub struct PillRectsState(pub Arc<Mutex<Vec<PillRect>>>);
pub struct UserHiddenState(pub Arc<AtomicBool>);
pub struct ShelfDragOutState(pub Arc<AtomicBool>);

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

pub fn position_overlay_on_monitor(
    window: &WebviewWindow,
    monitor_index: usize,
) -> tauri::Result<()> {
    let Some((work, _scale_factor)) = monitor::get_monitor_work_area(window, monitor_index) else {
        return Ok(());
    };

    let w = work.width().max(320) as u32;
    let h = work.height().max(240) as u32;
    window.set_size(PhysicalSize::new(w, h))?;
    window.set_position(PhysicalPosition::new(work.left, work.top))?;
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
pub fn set_exclude_from_capture(window: &WebviewWindow, exclude: bool) -> tauri::Result<()> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE, WDA_NONE,
    };

    let raw_hwnd = window.hwnd()?;
    let hwnd = HWND(raw_hwnd.0);
    let affinity = if exclude {
        WDA_EXCLUDEFROMCAPTURE
    } else {
        WDA_NONE
    };

    unsafe {
        let _ = SetWindowDisplayAffinity(hwnd, affinity);
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn set_exclude_from_capture(_window: &WebviewWindow, _exclude: bool) -> tauri::Result<()> {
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

#[cfg(windows)]
pub fn bring_to_front_for_tray_menu(window: &WebviewWindow) -> tauri::Result<()> {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        HWND_TOPMOST, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SetForegroundWindow, SetWindowPos,
    };

    let raw_hwnd = window.hwnd()?;
    let hwnd = HWND(raw_hwnd.0);

    unsafe {
        let _ = SetForegroundWindow(hwnd);
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
        );
    }

    Ok(())
}

#[cfg(not(windows))]
pub fn bring_to_front_for_tray_menu(_window: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(not(windows))]
pub fn apply_non_intrusive_styles(_window: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}

#[cfg(windows)]
pub fn start_click_through_watcher(
    window: WebviewWindow,
    pill_rects_state: Arc<Mutex<Vec<PillRect>>>,
    dragging_state: Arc<AtomicBool>,
    shelf_drag_out_state: Arc<AtomicBool>,
) {
    use std::thread;
    use std::time::Duration;
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetWindowRect, IsWindow};

    let _ = window.set_ignore_cursor_events(true);

    thread::spawn(move || {
        let raw_hwnd = match window.hwnd() {
            Ok(h) => h,
            Err(_) => return,
        };
        let hwnd = HWND(raw_hwnd.0);
        let mut was_inside = false;
        let mut was_lbutton_down = false;
        let mut ignoring_cursor = true;

        loop {
            if unsafe { !IsWindow(hwnd).as_bool() } {
                break;
            }

            if shelf_drag_out_state.load(Ordering::Relaxed) {
                if was_inside {
                    was_inside = false;
                }
                if !ignoring_cursor {
                    let _ = window.set_ignore_cursor_events(true);
                    ignoring_cursor = true;
                }
                thread::sleep(Duration::from_millis(16));
                continue;
            }

            if dragging_state.load(Ordering::Relaxed) {
                if !was_inside || ignoring_cursor {
                    let _ = window.set_ignore_cursor_events(false);
                    was_inside = true;
                    ignoring_cursor = false;
                }
                thread::sleep(Duration::from_millis(16));
                continue;
            }

            let mut cursor = POINT { x: 0, y: 0 };
            let mut win_rect = RECT::default();

            let ok = unsafe {
                GetCursorPos(&mut cursor).is_ok() && GetWindowRect(hwnd, &mut win_rect).is_ok()
            };

            if ok {
                let scale = window.scale_factor().unwrap_or(1.0);
                let rel_x = (cursor.x - win_rect.left) as f64 / scale;
                let rel_y = (cursor.y - win_rect.top) as f64 / scale;

                let is_lbutton =
                    unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };

                let rects = pill_rects_state
                    .lock()
                    .map(|g| g.clone())
                    .unwrap_or_default();

                let mut raw_inside = false;
                let mut has_tray_menu = false;
                let mut inside_tray_menu = false;
                for r in &rects {
                    let is_tray = r.id == "tray-menu";
                    if is_tray {
                        has_tray_menu = true;
                    }
                    let pad = if is_lbutton && r.id == "notch" {
                        22.0
                    } else {
                        6.0
                    };
                    let hit = rel_x >= r.x - pad
                        && rel_x <= r.x + r.width + pad
                        && rel_y >= r.y - pad
                        && rel_y <= r.y + r.height + pad;
                    if hit {
                        raw_inside = true;
                        if is_tray {
                            inside_tray_menu = true;
                        }
                    }
                }

                if has_tray_menu && !inside_tray_menu && is_lbutton && !was_lbutton_down {
                    let _ = window.emit("tray://context-menu-dismiss", ());
                }
                was_lbutton_down = is_lbutton;

                let is_inside = raw_inside || (was_inside && is_lbutton);

                if is_inside != was_inside {
                    was_inside = is_inside;
                    let next_ignore = !is_inside;
                    if next_ignore != ignoring_cursor {
                        let _ = window.set_ignore_cursor_events(next_ignore);
                        ignoring_cursor = next_ignore;
                    }
                    if !is_inside {
                        let _ = window.emit("island://cursor-outside", ());
                    }
                }
            }

            let sleep_ms = if was_inside { 16 } else { 28 };
            thread::sleep(Duration::from_millis(sleep_ms));
        }
    });
}

#[cfg(not(windows))]
pub fn start_click_through_watcher(
    _window: WebviewWindow,
    _pill_rects_state: Arc<Mutex<Vec<PillRect>>>,
    _dragging_state: Arc<AtomicBool>,
    _shelf_drag_out_state: Arc<AtomicBool>,
) {
}
