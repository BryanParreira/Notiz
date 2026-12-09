use std::sync::Arc;

use notiz_db_core::Db;

const DEV_BUNDLE_ID: &str = "com.notiz.dev";
const DB_FILENAME: &str = "app.db";

pub async fn open_desktop_db(identifier: &str) -> Arc<Db> {
    let db_path = desktop_db_dir(identifier).map(|dir| {
        if let Err(e) = std::fs::create_dir_all(&dir) {
            fatal_startup_error(&format!("Could not create {}: {e}", dir.display()));
        }
        dir.join(DB_FILENAME)
    });

    let db = match tauri_plugin_db::open_app_db(db_path.as_deref()).await {
        Ok(db) => db,
        Err(e) => {
            let location = db_path
                .as_deref()
                .map(|p| p.display().to_string())
                .unwrap_or_else(|| "memory".into());
            fatal_startup_error(&format!(
                "Could not open the app database at {location}: {e}. Your notes are not stored in this file. Quit, move the file aside, and open Notiz again."
            ))
        }
    };

    Arc::new(db)
}

/// Startup failures used to panic with no window, so the app just bounced in
/// the Dock. Show the reason before exiting.
fn fatal_startup_error(message: &str) -> ! {
    tracing::error!("fatal_startup_error: {message}");
    #[cfg(target_os = "macos")]
    {
        let escaped = message.replace('\\', "\\\\").replace('"', "\\\"");
        let _ = std::process::Command::new("/usr/bin/osascript")
            .arg("-e")
            .arg(format!(
                "display alert \"Notiz could not start\" message \"{escaped}\" as critical"
            ))
            .status();
    }
    panic!("{message}");
}

fn desktop_db_dir(identifier: &str) -> Option<std::path::PathBuf> {
    if identifier == DEV_BUNDLE_ID {
        return None;
    }

    let Some(data_dir) = dirs::data_dir() else {
        fatal_startup_error("The Application Support folder is not available.");
    };
    let Some(default_dir) = notiz_storage::global::compute_default_base(identifier) else {
        fatal_startup_error("The Application Support folder is not available.");
    };
    let identifier_dir = data_dir.join(identifier);

    if identifier_dir.join(DB_FILENAME).is_file() && !default_dir.join(DB_FILENAME).is_file() {
        Some(identifier_dir)
    } else {
        Some(default_dir)
    }
}
