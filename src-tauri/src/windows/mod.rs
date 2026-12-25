use tauri::{PhysicalPosition, WebviewWindow};

const TOP_MARGIN_LOGICAL: f64 = 6.0;

pub fn position_top_center(window: &WebviewWindow) -> tauri::Result<()> {
    let Some(monitor) = window.primary_monitor()? else {
        return Ok(());
    };

    let monitor_pos = monitor.position();
    let monitor_size = monitor.size();
    let scale_factor = monitor.scale_factor();
    let window_size = window.outer_size()?;

    let x = monitor_pos.x + (monitor_size.width as i32 - window_size.width as i32) / 2;
    let y = monitor_pos.y + (TOP_MARGIN_LOGICAL * scale_factor).round() as i32;

    window.set_position(PhysicalPosition::new(x, y))?;
    Ok(())
}
