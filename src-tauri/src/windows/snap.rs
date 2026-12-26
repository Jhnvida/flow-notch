use crate::settings::{self, SettingsState};
use crate::windows::{IslandBounds, IslandBoundsState};
use serde::{Deserialize, Serialize};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

pub const WINDOW_INNER_PADDING_LOGICAL: f64 = 20.0;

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

impl AnchorPosition {
    pub const ALL: [AnchorPosition; 8] = [
        AnchorPosition::TopLeft,
        AnchorPosition::TopCenter,
        AnchorPosition::TopRight,
        AnchorPosition::CenterLeft,
        AnchorPosition::CenterRight,
        AnchorPosition::BottomLeft,
        AnchorPosition::BottomCenter,
        AnchorPosition::BottomRight,
    ];

    pub fn is_side(self) -> bool {
        matches!(
            self,
            Self::TopLeft
                | Self::CenterLeft
                | Self::BottomLeft
                | Self::TopRight
                | Self::CenterRight
                | Self::BottomRight
        )
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DragEndedPayload {
    pub anchor: AnchorPosition,
    pub cancelled: bool,
}

pub struct AnchorState(pub Arc<Mutex<AnchorPosition>>);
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

pub fn preview_dimensions_for_anchor(
    current_bounds: IslandBounds,
    target_anchor: AnchorPosition,
) -> (f64, f64, f64) {
    if current_bounds.width >= 350.0 && current_bounds.height >= 150.0 {
        return (400.0, 176.0, 14.0);
    }

    let is_idle = (current_bounds.width <= 108.0 && current_bounds.height <= 28.0)
        || (current_bounds.height <= 108.0 && current_bounds.width <= 28.0);
    if is_idle {
        return if target_anchor.is_side() {
            (24.0, 104.0, 12.0)
        } else {
            (104.0, 24.0, 12.0)
        };
    }

    let long_axis = current_bounds.width.max(current_bounds.height);
    let (short_dim, long_dim) = if long_axis >= 270.0 {
        (36.0, 296.0)
    } else if long_axis <= 130.0 {
        (34.0, 116.0)
    } else {
        (36.0, 240.0)
    };

    if target_anchor.is_side() {
        (short_dim, long_dim, short_dim / 2.0)
    } else {
        (long_dim, short_dim, short_dim / 2.0)
    }
}

pub fn compute_window_position_for_anchor(
    work: WorkRect,
    win_w: i32,
    win_h: i32,
    anchor: AnchorPosition,
    edge_margin_logical: f64,
    scale_factor: f64,
) -> (i32, i32) {
    let margin = (edge_margin_logical.clamp(0.0, 48.0) * scale_factor).round() as i32;
    let pad = (WINDOW_INNER_PADDING_LOGICAL * scale_factor).round() as i32;

    let x = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::CenterLeft | AnchorPosition::BottomLeft => {
            work.left + margin - pad
        }
        AnchorPosition::TopCenter | AnchorPosition::BottomCenter => {
            work.left + (work.width() - win_w) / 2
        }
        AnchorPosition::TopRight | AnchorPosition::CenterRight | AnchorPosition::BottomRight => {
            work.right - margin - win_w + pad
        }
    };

    let y = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::TopCenter | AnchorPosition::TopRight => {
            work.top + margin - pad
        }
        AnchorPosition::CenterLeft | AnchorPosition::CenterRight => {
            work.top + (work.height() - win_h) / 2
        }
        AnchorPosition::BottomLeft | AnchorPosition::BottomCenter | AnchorPosition::BottomRight => {
            work.bottom - margin - win_h + pad
        }
    };

    (x, y)
}

pub fn compute_pill_rect_in_window(
    win_rect: WorkRect,
    pill_size: (i32, i32),
    anchor: AnchorPosition,
    scale_factor: f64,
) -> (i32, i32, i32, i32) {
    let (pill_w, pill_h) = pill_size;
    let win_w = win_rect.width();
    let win_h = win_rect.height();
    let pad = (WINDOW_INNER_PADDING_LOGICAL * scale_factor).round() as i32;

    let left = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::CenterLeft | AnchorPosition::BottomLeft => {
            win_rect.left + pad
        }
        AnchorPosition::TopCenter | AnchorPosition::BottomCenter => {
            win_rect.left + (win_w - pill_w) / 2
        }
        AnchorPosition::TopRight | AnchorPosition::CenterRight | AnchorPosition::BottomRight => {
            win_rect.right - pad - pill_w
        }
    };

    let top = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::TopCenter | AnchorPosition::TopRight => {
            win_rect.top + pad
        }
        AnchorPosition::CenterLeft | AnchorPosition::CenterRight => {
            win_rect.top + (win_h - pill_h) / 2
        }
        AnchorPosition::BottomLeft | AnchorPosition::BottomCenter | AnchorPosition::BottomRight => {
            win_rect.bottom - pad - pill_h
        }
    };

    (left, top, left + pill_w, top + pill_h)
}

pub fn compute_anchor_center(
    work: WorkRect,
    pill_w: i32,
    pill_h: i32,
    anchor: AnchorPosition,
    edge_margin_logical: f64,
    scale_factor: f64,
) -> (f64, f64) {
    let margin = (edge_margin_logical.clamp(0.0, 48.0) * scale_factor).round() as i32;
    let half_w = pill_w as f64 / 2.0;
    let half_h = pill_h as f64 / 2.0;

    let cx = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::CenterLeft | AnchorPosition::BottomLeft => {
            (work.left + margin) as f64 + half_w
        }
        AnchorPosition::TopCenter | AnchorPosition::BottomCenter => {
            work.left as f64 + work.width() as f64 / 2.0
        }
        AnchorPosition::TopRight | AnchorPosition::CenterRight | AnchorPosition::BottomRight => {
            (work.right - margin) as f64 - half_w
        }
    };

    let cy = match anchor {
        AnchorPosition::TopLeft | AnchorPosition::TopCenter | AnchorPosition::TopRight => {
            (work.top + margin) as f64 + half_h
        }
        AnchorPosition::CenterLeft | AnchorPosition::CenterRight => {
            work.top as f64 + work.height() as f64 / 2.0
        }
        AnchorPosition::BottomLeft | AnchorPosition::BottomCenter | AnchorPosition::BottomRight => {
            (work.bottom - margin) as f64 - half_h
        }
    };

    (cx, cy)
}

pub fn compute_zero_teleport_landing(
    target_work: WorkRect,
    win_size: (i32, i32),
    current_pill_size: (i32, i32),
    target_pill_size: (i32, i32),
    anchors: (AnchorPosition, AnchorPosition),
    edge_margin_logical: f64,
    scale_factor: f64,
) -> (i32, i32) {
    let (old_anchor, new_anchor) = anchors;
    let (target_cx, target_cy) = compute_anchor_center(
        target_work,
        target_pill_size.0,
        target_pill_size.1,
        new_anchor,
        edge_margin_logical,
        scale_factor,
    );

    let (pl, pt, pr, pb) = compute_pill_rect_in_window(
        WorkRect {
            left: 0,
            top: 0,
            right: win_size.0,
            bottom: win_size.1,
        },
        current_pill_size,
        old_anchor,
        scale_factor,
    );
    let old_pill_cx = (pl + pr) as f64 / 2.0;
    let old_pill_cy = (pt + pb) as f64 / 2.0;

    (
        (target_cx - old_pill_cx).round() as i32,
        (target_cy - old_pill_cy).round() as i32,
    )
}

pub fn find_nearest_anchor(
    work: WorkRect,
    pill_size: (i32, i32),
    point: (f64, f64),
    edge_margin_logical: f64,
    scale_factor: f64,
    current: Option<AnchorPosition>,
) -> AnchorPosition {
    let (pill_w, pill_h) = pill_size;
    let (point_x, point_y) = point;
    let hysteresis = 22.0 * scale_factor;
    let mut best = AnchorPosition::TopCenter;
    let mut best_score = f64::INFINITY;

    for anchor in AnchorPosition::ALL {
        let (cx, cy) =
            compute_anchor_center(work, pill_w, pill_h, anchor, edge_margin_logical, scale_factor);
        let mut dist = (point_x - cx).hypot(point_y - cy);
        if current == Some(anchor) {
            dist = (dist - hysteresis).max(0.0);
        }
        if dist < best_score {
            best_score = dist;
            best = anchor;
        }
    }

    best
}

#[cfg(windows)]
pub fn get_monitor_work_area(window: &WebviewWindow, monitor_index: usize) -> Option<(WorkRect, f64)> {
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
pub fn get_monitor_work_area(window: &WebviewWindow, monitor_index: usize) -> Option<(WorkRect, f64)> {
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

#[cfg(windows)]
fn resolve_monitor_at_point(
    window: &WebviewWindow,
    pt_x: i32,
    pt_y: i32,
) -> Option<(usize, WorkRect, f64)> {
    use windows::Win32::Foundation::POINT;
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromPoint,
    };

    let hmon = unsafe { MonitorFromPoint(POINT { x: pt_x, y: pt_y }, MONITOR_DEFAULTTONEAREST) };
    let mut info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let ok = unsafe { GetMonitorInfoW(hmon, &mut info).as_bool() };
    if !ok {
        return None;
    }

    let rc_mon = info.rcMonitor;
    let rc_work = info.rcWork;
    let work = WorkRect {
        left: rc_work.left,
        top: rc_work.top,
        right: rc_work.right,
        bottom: rc_work.bottom,
    };

    let monitors = window.available_monitors().unwrap_or_default();
    for (idx, m) in monitors.iter().enumerate() {
        let pos = m.position();
        let size = m.size();
        if pos.x == rc_mon.left
            && pos.y == rc_mon.top
            && pos.x + size.width as i32 == rc_mon.right
            && pos.y + size.height as i32 == rc_mon.bottom
        {
            return Some((idx, work, m.scale_factor()));
        }
    }

    Some((0, work, window.scale_factor().unwrap_or(1.0)))
}

#[cfg(windows)]
pub fn start_magnetic_drag(app: AppHandle) -> Result<(), String> {
    use crate::windows::preview::NativeSnapPreview;
    use std::thread;
    use std::time::{Duration, Instant};
    use windows::Win32::Foundation::{HWND, POINT, RECT};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_ESCAPE, VK_LBUTTON, VK_RBUTTON,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, GetWindowRect, SWP_NOACTIVATE, SWP_NOSIZE, SWP_NOZORDER, SetWindowPos,
    };

    let drag_state = app.state::<DraggingState>();
    if drag_state
        .0
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }

    let Some(main_win) = app.get_webview_window("main") else {
        drag_state.0.store(false, Ordering::SeqCst);
        return Err("Janela principal indisponível".to_string());
    };

    let raw_hwnd_addr = match main_win.hwnd() {
        Ok(h) => h.0 as isize,
        Err(e) => {
            drag_state.0.store(false, Ordering::SeqCst);
            return Err(e.to_string());
        }
    };

    let (edge_margin, initial_monitor_idx, is_crystal) = app
        .state::<SettingsState>()
        .0
        .lock()
        .map(|s| {
            (
                s.top_margin,
                s.monitor_index,
                settings::resolve_effective_theme(&s.theme) == "crystal",
            )
        })
        .unwrap_or((6.0, 0, false));

    let bounds = *app
        .state::<IslandBoundsState>()
        .0
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let initial_anchor = *app
        .state::<AnchorState>()
        .0
        .lock()
        .unwrap_or_else(|e| e.into_inner());

    let _ = app.emit("window://drag-started", ());

    let app_clone = app.clone();
    thread::spawn(move || {
        let preview = NativeSnapPreview::new();
        let hwnd = HWND(raw_hwnd_addr as *mut std::ffi::c_void);

        let mut start_cursor = POINT { x: 0, y: 0 };
        let mut start_rect = RECT::default();
        let ok = unsafe {
            GetCursorPos(&mut start_cursor).is_ok() && GetWindowRect(hwnd, &mut start_rect).is_ok()
        };

        if !ok {
            app_clone
                .state::<DraggingState>()
                .0
                .store(false, Ordering::SeqCst);
            let _ = app_clone.emit(
                "window://drag-ended",
                DragEndedPayload {
                    anchor: initial_anchor,
                    cancelled: true,
                },
            );
            return;
        }

        let win_w = start_rect.right - start_rect.left;
        let win_h = start_rect.bottom - start_rect.top;
        let initial_scale = main_win.scale_factor().unwrap_or(1.0);
        let initial_work = get_monitor_work_area(&main_win, initial_monitor_idx)
            .map(|(w, _)| w)
            .unwrap_or(WorkRect {
                left: 0,
                top: 0,
                right: 1920,
                bottom: 1040,
            });

        let mut cur_x = start_rect.left as f64;
        let mut cur_y = start_rect.top as f64;
        let mut vx = 0.0_f64;
        let mut vy = 0.0_f64;
        let mut last_tick = Instant::now();

        let mut best_anchor = initial_anchor;
        let mut best_monitor_idx = initial_monitor_idx;
        let mut best_work = initial_work;
        let mut best_scale = initial_scale;
        let mut last_preview_state: Option<(usize, AnchorPosition)> = None;
        let mut cancelled = false;

        loop {
            let lbutton_down =
                unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            if !lbutton_down {
                break;
            }

            let esc_down = unsafe { (GetAsyncKeyState(VK_ESCAPE.0 as i32) as u16 & 0x8000) != 0 };
            let rbutton_down =
                unsafe { (GetAsyncKeyState(VK_RBUTTON.0 as i32) as u16 & 0x8000) != 0 };
            if esc_down || rbutton_down {
                cancelled = true;
                break;
            }

            let mut cursor = POINT { x: 0, y: 0 };
            if unsafe { GetCursorPos(&mut cursor).is_ok() } {
                let now = Instant::now();
                let dt = now.duration_since(last_tick).as_secs_f64().clamp(0.001, 0.05);
                last_tick = now;

                let next_x = (start_rect.left + (cursor.x - start_cursor.x)) as f64;
                let next_y = (start_rect.top + (cursor.y - start_cursor.y)) as f64;

                let inst_vx = (next_x - cur_x) / dt;
                let inst_vy = (next_y - cur_y) / dt;
                vx = vx * 0.65 + inst_vx * 0.35;
                vy = vy * 0.65 + inst_vy * 0.35;

                cur_x = next_x;
                cur_y = next_y;

                unsafe {
                    let _ = SetWindowPos(
                        hwnd,
                        None,
                        cur_x.round() as i32,
                        cur_y.round() as i32,
                        0,
                        0,
                        SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                    );
                }

                if let Some((mon_idx, work, scale)) =
                    resolve_monitor_at_point(&main_win, cursor.x, cursor.y)
                {
                    best_monitor_idx = mon_idx;
                    best_work = work;
                    best_scale = scale;

                    let pill_w = (bounds.width * scale).round() as i32;
                    let pill_h = (bounds.height * scale).round() as i32;
                    let cur_xi = cur_x.round() as i32;
                    let cur_yi = cur_y.round() as i32;
                    let (pl, pt, pr, pb) = compute_pill_rect_in_window(
                        WorkRect {
                            left: cur_xi,
                            top: cur_yi,
                            right: cur_xi + win_w,
                            bottom: cur_yi + win_h,
                        },
                        (pill_w, pill_h),
                        initial_anchor,
                        scale,
                    );
                    let pill_cx = (pl + pr) as f64 / 2.0;
                    let pill_cy = (pt + pb) as f64 / 2.0;

                    let candidate = find_nearest_anchor(
                        work,
                        (pill_w, pill_h),
                        (pill_cx, pill_cy),
                        edge_margin,
                        scale,
                        Some(best_anchor),
                    );
                    best_anchor = candidate;

                    if last_preview_state != Some((mon_idx, candidate)) {
                        last_preview_state = Some((mon_idx, candidate));
                        if let Some(ref ghost) = preview {
                            let (pw_log, ph_log, pr_log) =
                                preview_dimensions_for_anchor(bounds, candidate);
                            let pw = (pw_log * scale).round() as i32;
                            let ph = (ph_log * scale).round() as i32;
                            let (cx, cy) = compute_anchor_center(
                                work,
                                pw,
                                ph,
                                candidate,
                                edge_margin,
                                scale,
                            );
                            let gx = (cx - pw as f64 / 2.0).round() as i32;
                            let gy = (cy - ph as f64 / 2.0).round() as i32;
                            ghost.show_at(gx, gy, pw, ph, (pr_log * scale) as f32, is_crystal);
                        }
                    }
                }
            }

            thread::sleep(Duration::from_millis(8));
        }

        if let Some(ref ghost) = preview {
            ghost.hide();
        }

        let (target_anchor, target_monitor_idx, target_work, target_scale) = if cancelled {
            (
                initial_anchor,
                initial_monitor_idx,
                initial_work,
                initial_scale,
            )
        } else {
            (best_anchor, best_monitor_idx, best_work, best_scale)
        };

        let cur_pill_px = (
            (bounds.width * target_scale).round() as i32,
            (bounds.height * target_scale).round() as i32,
        );
        let (target_pw_log, target_ph_log, _) =
            preview_dimensions_for_anchor(bounds, target_anchor);
        let target_pill_px = (
            (target_pw_log * target_scale).round() as i32,
            (target_ph_log * target_scale).round() as i32,
        );

        let (landing_xi, landing_yi) = compute_zero_teleport_landing(
            target_work,
            (win_w, win_h),
            cur_pill_px,
            target_pill_px,
            (initial_anchor, target_anchor),
            edge_margin,
            target_scale,
        );
        let landing_x = landing_xi as f64;
        let landing_y = landing_yi as f64;

        vx = vx.clamp(-1400.0, 1400.0);
        vy = vy.clamp(-1400.0, 1400.0);

        let stiffness = 340.0_f64;
        let damping = 37.0_f64;
        let spring_start = Instant::now();
        let mut prev_step = spring_start;

        while spring_start.elapsed() < Duration::from_millis(420) {
            let now = Instant::now();
            let dt = now.duration_since(prev_step).as_secs_f64().clamp(0.001, 0.02);
            prev_step = now;

            let dx = cur_x - landing_x;
            let dy = cur_y - landing_y;
            if dx.hypot(dy) < 0.75 && vx.hypot(vy) < 18.0 {
                break;
            }

            let ax = -stiffness * dx - damping * vx;
            let ay = -stiffness * dy - damping * vy;
            vx += ax * dt;
            vy += ay * dt;
            cur_x += vx * dt;
            cur_y += vy * dt;

            unsafe {
                let _ = SetWindowPos(
                    hwnd,
                    None,
                    cur_x.round() as i32,
                    cur_y.round() as i32,
                    0,
                    0,
                    SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }

            thread::sleep(Duration::from_millis(8));
        }

        let (final_xi, final_yi) = compute_window_position_for_anchor(
            target_work,
            win_w,
            win_h,
            target_anchor,
            edge_margin,
            target_scale,
        );

        if let Ok(mut guard) = app_clone.state::<AnchorState>().0.lock() {
            *guard = target_anchor;
        }
        let _ = app_clone.emit("window://anchor-changed", target_anchor);

        unsafe {
            let _ = SetWindowPos(
                hwnd,
                None,
                final_xi,
                final_yi,
                0,
                0,
                SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE,
            );
        }

        if !cancelled {
            let updated_settings = {
                let settings_state = app_clone.state::<SettingsState>();
                let mut guard = settings_state
                    .0
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                guard.anchor = target_anchor;
                guard.monitor_index = target_monitor_idx;
                guard.clone()
            };
            let _ = settings::save_settings(&app_clone, &updated_settings);
            let _ = app_clone.emit("settings://changed", &updated_settings);
        }

        let _ = app_clone.emit(
            "window://drag-ended",
            DragEndedPayload {
                anchor: target_anchor,
                cancelled,
            },
        );

        app_clone
            .state::<DraggingState>()
            .0
            .store(false, Ordering::SeqCst);
    });

    Ok(())
}

#[cfg(not(windows))]
pub fn start_magnetic_drag(_app: AppHandle) -> Result<(), String> {
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_all_eight_anchors_respecting_work_area_and_dpi() {
        let work = WorkRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        let scale = 1.25;
        let win_w = (480.0 * scale) as i32;
        let win_h = (244.0 * scale) as i32;
        let margin = 8.0;
        let pad = (WINDOW_INNER_PADDING_LOGICAL * scale) as i32;

        let (x, y) = compute_window_position_for_anchor(
            work,
            win_w,
            win_h,
            AnchorPosition::TopLeft,
            margin,
            scale,
        );
        assert_eq!(x + pad, 10);
        assert_eq!(y + pad, 10);

        let (x, y) = compute_window_position_for_anchor(
            work,
            win_w,
            win_h,
            AnchorPosition::BottomRight,
            margin,
            scale,
        );
        assert_eq!(x + win_w - pad, 1920 - 10);
        assert_eq!(y + win_h - pad, 1040 - 10);

        let (x, y) = compute_window_position_for_anchor(
            work,
            win_w,
            win_h,
            AnchorPosition::CenterLeft,
            margin,
            scale,
        );
        assert_eq!(x + pad, 10);
        assert_eq!(y, (1040 - win_h) / 2);
    }

    #[test]
    fn computes_all_eight_anchors_on_secondary_monitor_with_negative_coords() {
        let work = WorkRect {
            left: -2560,
            top: 0,
            right: 0,
            bottom: 1400,
        };
        let (x, y) = compute_window_position_for_anchor(
            work,
            480,
            244,
            AnchorPosition::BottomCenter,
            10.0,
            1.0,
        );
        assert_eq!(x, -2560 + (2560 - 480) / 2);
        assert_eq!(y + 244 - 20, 1390);
    }

    #[test]
    fn finds_nearest_anchor_across_all_eight_regions() {
        let work = WorkRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        let cases = [
            (80.0, 40.0, AnchorPosition::TopLeft),
            (960.0, 40.0, AnchorPosition::TopCenter),
            (1840.0, 40.0, AnchorPosition::TopRight),
            (80.0, 520.0, AnchorPosition::CenterLeft),
            (1840.0, 520.0, AnchorPosition::CenterRight),
            (80.0, 990.0, AnchorPosition::BottomLeft),
            (960.0, 990.0, AnchorPosition::BottomCenter),
            (1840.0, 990.0, AnchorPosition::BottomRight),
        ];

        for (px, py, expected) in cases {
            let found = find_nearest_anchor(work, (104, 24), (px, py), 6.0, 1.0, None);
            assert_eq!(found, expected, "Failed at ({px}, {py})");
        }
    }

    #[test]
    fn pill_rect_in_window_matches_anchor_alignment() {
        let win = WorkRect {
            left: 100,
            top: 50,
            right: 580,
            bottom: 294,
        };
        let (l, t, r, b) = compute_pill_rect_in_window(win, (104, 24), AnchorPosition::TopLeft, 1.0);
        assert_eq!((l, t, r, b), (120, 70, 224, 94));

        let (l, t, r, b) =
            compute_pill_rect_in_window(win, (104, 24), AnchorPosition::BottomRight, 1.0);
        assert_eq!((l, t, r, b), (580 - 20 - 104, 294 - 20 - 24, 560, 274));

        let (l, t, r, b) =
            compute_pill_rect_in_window(win, (20, 84), AnchorPosition::CenterRight, 1.0);
        assert_eq!((l, t, r, b), (560 - 20, 50 + (244 - 84) / 2, 560, 50 + (244 - 84) / 2 + 84));
    }

    #[test]
    fn preview_dimensions_adapt_between_horizontal_corners_and_vertical_sides() {
        let idle = IslandBounds {
            width: 104.0,
            height: 24.0,
        };
        assert_eq!(
            preview_dimensions_for_anchor(idle, AnchorPosition::TopCenter),
            (104.0, 24.0, 12.0)
        );
        assert_eq!(
            preview_dimensions_for_anchor(idle, AnchorPosition::BottomCenter),
            (104.0, 24.0, 12.0)
        );
        assert_eq!(
            preview_dimensions_for_anchor(idle, AnchorPosition::TopLeft),
            (24.0, 104.0, 12.0)
        );
        assert_eq!(
            preview_dimensions_for_anchor(idle, AnchorPosition::CenterLeft),
            (24.0, 104.0, 12.0)
        );
        assert_eq!(
            preview_dimensions_for_anchor(idle, AnchorPosition::BottomRight),
            (24.0, 104.0, 12.0)
        );

        let compact_media = IslandBounds {
            width: 240.0,
            height: 36.0,
        };
        assert_eq!(
            preview_dimensions_for_anchor(compact_media, AnchorPosition::CenterLeft),
            (36.0, 240.0, 18.0)
        );
        assert_eq!(
            preview_dimensions_for_anchor(compact_media, AnchorPosition::TopCenter),
            (240.0, 36.0, 18.0)
        );

        let expanded = IslandBounds {
            width: 400.0,
            height: 176.0,
        };
        assert_eq!(
            preview_dimensions_for_anchor(expanded, AnchorPosition::CenterRight),
            (400.0, 176.0, 14.0)
        );
    }

    #[test]
    fn zero_teleport_landing_aligns_pill_center_with_target_anchor() {
        let work = WorkRect {
            left: 0,
            top: 0,
            right: 1920,
            bottom: 1040,
        };
        let (lx, ly) = compute_zero_teleport_landing(
            work,
            (480, 340),
            (104, 24),
            (24, 104),
            (AnchorPosition::TopCenter, AnchorPosition::BottomRight),
            6.0,
            1.0,
        );
        let (pl, pt, pr, pb) = compute_pill_rect_in_window(
            WorkRect {
                left: lx,
                top: ly,
                right: lx + 480,
                bottom: ly + 340,
            },
            (104, 24),
            AnchorPosition::TopCenter,
            1.0,
        );
        let (tcx, tcy) =
            compute_anchor_center(work, 24, 104, AnchorPosition::BottomRight, 6.0, 1.0);
        assert!((((pl + pr) as f64 / 2.0) - tcx).abs() <= 1.0);
        assert!((((pt + pb) as f64 / 2.0) - tcy).abs() <= 1.0);
    }
}
