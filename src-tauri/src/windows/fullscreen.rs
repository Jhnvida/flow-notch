use crate::settings::AppSettings;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::WebviewWindow;

#[cfg(windows)]
pub fn start_fullscreen_watcher(
    window: WebviewWindow,
    settings_state: Arc<Mutex<AppSettings>>,
    user_hidden: Arc<AtomicBool>,
) {
    use std::thread;
    use std::time::Duration;
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
    };
    use windows::Win32::UI::Shell::{
        QUNS_BUSY, QUNS_RUNNING_D3D_FULL_SCREEN, SHQueryUserNotificationState,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GWL_STYLE, GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowRect, HWND_TOPMOST,
        IsWindow, IsWindowVisible, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SetWindowPos,
        WS_CAPTION,
    };

    thread::spawn(move || {
        let raw_self = match window.hwnd() {
            Ok(h) => h.0,
            Err(_) => return,
        };
        let self_hwnd = HWND(raw_self);
        let mut hidden_by_fullscreen = false;
        let mut topmost_refresh_ticks: u8 = 0;

        let is_shell_class = |hwnd: HWND| -> bool {
            let mut buf = [0u16; 64];
            let len = unsafe { GetClassNameW(hwnd, &mut buf) };
            if len <= 0 {
                return false;
            }
            let name = String::from_utf16_lossy(&buf[..len as usize]);
            matches!(
                name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
            )
        };

        loop {
            if unsafe { !IsWindow(self_hwnd).as_bool() } {
                break;
            }

            let auto_hide = settings_state
                .lock()
                .map(|s| s.auto_hide_fullscreen)
                .unwrap_or(true);

            let manually_hidden = user_hidden.load(Ordering::Relaxed);

            if manually_hidden {
                thread::sleep(Duration::from_millis(350));
                continue;
            }

            if !auto_hide {
                if hidden_by_fullscreen {
                    let _ = window.show();
                    hidden_by_fullscreen = false;
                }
                topmost_refresh_ticks = topmost_refresh_ticks.wrapping_add(1);
                if topmost_refresh_ticks >= 4 {
                    topmost_refresh_ticks = 0;
                    unsafe {
                        let _ = SetWindowPos(
                            self_hwnd,
                            HWND_TOPMOST,
                            0,
                            0,
                            0,
                            0,
                            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                        );
                    }
                }
                thread::sleep(Duration::from_millis(350));
                continue;
            }

            topmost_refresh_ticks = 0;

            let is_fullscreen = unsafe {
                let mut d3d_full = false;
                if let Ok(qstate) = SHQueryUserNotificationState()
                    && (qstate == QUNS_RUNNING_D3D_FULL_SCREEN || qstate == QUNS_BUSY)
                {
                    d3d_full = true;
                }

                let mut fg_full = false;
                let mut d3d_on_same_monitor = true;
                let fg = GetForegroundWindow();
                if !fg.0.is_null()
                    && fg != self_hwnd
                    && IsWindowVisible(fg).as_bool()
                    && !is_shell_class(fg)
                {
                    let self_mon = MonitorFromWindow(self_hwnd, MONITOR_DEFAULTTONEAREST);
                    let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
                    d3d_on_same_monitor = self_mon == fg_mon;

                    if d3d_on_same_monitor {
                        let mut fg_rect = RECT::default();
                        let mut mon_info = MONITORINFO {
                            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                            ..Default::default()
                        };

                        if GetWindowRect(fg, &mut fg_rect).is_ok()
                            && GetMonitorInfoW(fg_mon, &mut mon_info).as_bool()
                        {
                            let m = mon_info.rcMonitor;
                            let covers_entire_monitor = fg_rect.left <= m.left
                                && fg_rect.top <= m.top
                                && fg_rect.right >= m.right
                                && fg_rect.bottom >= m.bottom;

                            let style = GetWindowLongW(fg, GWL_STYLE) as u32;
                            let has_caption = (style & WS_CAPTION.0) == WS_CAPTION.0;

                            if covers_entire_monitor && !has_caption {
                                fg_full = true;
                            }
                        }
                    }
                }

                (d3d_full && d3d_on_same_monitor) || fg_full
            };

            if is_fullscreen && !hidden_by_fullscreen {
                let _ = window.hide();
                hidden_by_fullscreen = true;
            } else if !is_fullscreen && hidden_by_fullscreen {
                let _ = window.show();
                hidden_by_fullscreen = false;
            }

            thread::sleep(Duration::from_millis(250));
        }
    });
}

#[cfg(not(windows))]
pub fn start_fullscreen_watcher(
    _window: WebviewWindow,
    _settings_state: Arc<Mutex<AppSettings>>,
    _user_hidden: Arc<AtomicBool>,
) {
}
