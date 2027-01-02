use serde::{Deserialize, Serialize};
use std::sync::{Arc, atomic::AtomicBool};
use tauri::WebviewWindow;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum AnchorPosition {
    TopLeft,
    #[default]
    TopCenter,
    TopRight,
    CenterLeft,
    CenterRight,
    BottomLeft,
    BottomCenter,
    BottomRight,
}

pub struct DraggingState(pub Arc<AtomicBool>);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WorkRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

impl WorkRect {
    pub fn width(self) -> i32 {
        self.right - self.left
    }

    pub fn height(self) -> i32 {
        self.bottom - self.top
    }
}

#[cfg(windows)]
pub fn get_monitor_work_area(
    window: &WebviewWindow,
    monitor_index: usize,
) -> Option<(WorkRect, f64)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromPoint,
    };

    let monitors = window.available_monitors().unwrap_or_default();
    let chosen = monitors
        .get(monitor_index)
        .cloned()
        .or_else(|| window.primary_monitor().ok().flatten())?;

    let pos = chosen.position();
    let size = chosen.size();
    let scale = chosen.scale_factor();

    let center_pt = POINT {
        x: pos.x + (size.width as i32) / 2,
        y: pos.y + (size.height as i32) / 2,
    };

    unsafe {
        let hmon = MonitorFromPoint(center_pt, MONITOR_DEFAULTTONEAREST);
        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut info).as_bool() {
            let r = info.rcWork;
            return Some((
                WorkRect {
                    left: r.left,
                    top: r.top,
                    right: r.right,
                    bottom: r.bottom,
                },
                scale,
            ));
        }
    }

    Some((
        WorkRect {
            left: pos.x,
            top: pos.y,
            right: pos.x + size.width as i32,
            bottom: pos.y + size.height as i32,
        },
        scale,
    ))
}

#[cfg(not(windows))]
pub fn get_monitor_work_area(
    window: &WebviewWindow,
    monitor_index: usize,
) -> Option<(WorkRect, f64)> {
    let monitors = window.available_monitors().unwrap_or_default();
    let chosen = monitors
        .get(monitor_index)
        .cloned()
        .or_else(|| window.primary_monitor().ok().flatten())?;
    let pos = chosen.position();
    let size = chosen.size();
    Some((
        WorkRect {
            left: pos.x,
            top: pos.y,
            right: pos.x + size.width as i32,
            bottom: pos.y + size.height as i32,
        },
        chosen.scale_factor(),
    ))
}
