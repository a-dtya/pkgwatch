use tauri_plugin_shell::ShellExt;
use tauri_plugin_shell::process::CommandEvent;
use tauri::{Emitter, Manager};
use std::fs;

// NEW: Command to securely save the downloaded catalog to the Windows AppData folder
#[tauri::command]
fn save_catalog(app: tauri::AppHandle, catalog_data: String) -> Result<String, String> {
    // 1. Get the secure AppData directory for this specific app
    let app_data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    
    // 2. Ensure the folder exists on the machine
    fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
    
    // 3. Create the full path to the catalog.json file
    let catalog_path = app_data_dir.join("catalog.json");
    
    // 4. Write the downloaded string to the file system
    fs::write(&catalog_path, catalog_data).map_err(|e| e.to_string())?;
    
    // 5. Return the absolute string path back to React
    Ok(catalog_path.to_string_lossy().to_string())
}

// UPDATED: Now accepts `catalog_path` from React
#[tauri::command]
async fn start_baseline_scan(app: tauri::AppHandle, catalog_path: String) -> Result<(), String> {
    // Target the sidecar and pass the dynamic catalog path
    let sidecar_command = app
        .shell()
        .sidecar("bumblebee-engine")
        .map_err(|e| format!("Failed to find sidecar: {}", e))?
        .args(["scan", "--profile", "baseline", "--exposure-catalog", &catalog_path]); // Added flag here!

    let (mut rx, _child) = sidecar_command.spawn().map_err(|e| format!("Failed to spawn: {}", e))?;

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(line) => {
                    let json_string = String::from_utf8_lossy(&line).into_owned();
                    let _ = app.emit("scan_result_line", json_string);
                }
                CommandEvent::Stderr(line) => {
                    let err_msg = String::from_utf8_lossy(&line).into_owned();
                    println!("🛑 GO ENGINE ERROR: {}", err_msg);
                }
                CommandEvent::Terminated(payload) => {
                    let _ = app.emit("scan_finished", payload.code);
                }
                _ => {} 
            }
        }
    });

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        // Register BOTH commands here
        .invoke_handler(tauri::generate_handler![save_catalog, start_baseline_scan])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}