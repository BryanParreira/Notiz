use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use tauri::{Emitter, Listener, Manager};

pub const FLUSH_REQUEST_EVENT: &str = "notiz://flush-request";
pub const FLUSH_DONE_EVENT: &str = "notiz://flush-done";
const FLUSH_TIMEOUT: Duration = Duration::from_secs(3);

static FLUSHED: AtomicBool = AtomicBool::new(false);

/// Returns true the first time it is called, so the caller defers the exit
/// once while the main window writes pending note edits to disk.
pub fn should_flush_before_exit() -> bool {
    !FLUSHED.swap(true, Ordering::SeqCst)
}

/// Asks the main window to save pending edits and waits for its answer, up to a
/// timeout. Only the main window persists data, so it is the only one asked.
pub async fn flush_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if app.get_webview_window("main").is_none() {
        return;
    }

    let (tx, rx) = tokio::sync::oneshot::channel::<()>();
    let listener = app.once(FLUSH_DONE_EVENT, move |_| {
        let _ = tx.send(());
    });

    if let Err(e) = app.emit_to("main", FLUSH_REQUEST_EVENT, ()) {
        tracing::warn!("flush_request_emit_failed: {e}");
        app.unlisten(listener);
        return;
    }

    if tokio::time::timeout(FLUSH_TIMEOUT, rx).await.is_err() {
        tracing::warn!("flush_before_exit_timed_out");
        app.unlisten(listener);
    }
}
