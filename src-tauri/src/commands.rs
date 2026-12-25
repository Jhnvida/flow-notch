use crate::windows::IslandBoundsState;
use tauri::State;

#[tauri::command]
pub fn ping() -> &'static str {
    "pong"
}

#[tauri::command]
pub fn set_island_bounds(
    width: f64,
    height: f64,
    state: State<'_, IslandBoundsState>,
) -> Result<(), String> {
    let mut bounds = state
        .0
        .lock()
        .map_err(|_| "Falha ao acessar estado de dimensões da ilha".to_string())?;
    bounds.width = width.clamp(40.0, 440.0);
    bounds.height = height.clamp(16.0, 200.0);
    Ok(())
}
