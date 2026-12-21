mod sim;

use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
};
use tauri::{AppHandle, Manager, State};

/// Holds the stop-flag of the running SimConnect thread (if any).
#[derive(Default)]
struct SimState {
    stop: Mutex<Option<Arc<AtomicBool>>>,
}

fn career_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("career.json"))
}

/// Loads the saved career (logbook, pilot name, ...). Returns null on first launch.
#[tauri::command]
fn load_career_data(app: AppHandle) -> Result<Option<serde_json::Value>, String> {
    let path = career_path(&app)?;
    let backup = path.with_extension("json.bak");

    for candidate in [&path, &backup] {
        if let Ok(text) = fs::read_to_string(candidate) {
            if let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) {
                return Ok(Some(value));
            }
        }
    }
    Ok(None)
}

/// Saves the career safely: write temp file, keep a backup of the previous save, then swap.
#[tauri::command]
fn save_career_data(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    let path = career_path(&app)?;
    let tmp = path.with_extension("json.tmp");
    let backup = path.with_extension("json.bak");

    let text = serde_json::to_string_pretty(&payload).map_err(|e| e.to_string())?;
    fs::write(&tmp, text).map_err(|e| e.to_string())?;
    if path.exists() {
        let _ = fs::copy(&path, &backup);
    }
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    Ok(())
}

/// Starts (or restarts) the MSFS SimConnect link. It keeps retrying until the sim is running.
#[tauri::command]
fn sim_connect(app: AppHandle, state: State<'_, SimState>) {
    let mut guard = state.stop.lock().unwrap();
    if let Some(old) = guard.take() {
        old.store(true, Ordering::SeqCst);
    }
    let stop = Arc::new(AtomicBool::new(false));
    *guard = Some(stop.clone());
    sim::spawn(app, stop);
}

#[tauri::command]
fn sim_disconnect(state: State<'_, SimState>) {
    if let Some(stop) = state.stop.lock().unwrap().take() {
        stop.store(true, Ordering::SeqCst);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(SimState::default())
        .invoke_handler(tauri::generate_handler![
            load_career_data,
            save_career_data,
            sim_connect,
            sim_disconnect
        ])
        .run(tauri::generate_context!())
        .expect("error while running FS Freight Ops");
}
