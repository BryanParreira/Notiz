import { showTransientToast } from "~/sidebar/toast/transient";

let lastSaveFailureToastAt = 0;
const SAVE_FAILURE_TOAST_INTERVAL_MS = 30000;

// Save errors used to reach only the console, so people kept typing into notes
// that were not being written. Tell them, at most every 30 seconds.
export function reportSaveFailure(label: string, error: unknown) {
  console.error(`[${label}] save error:`, error);

  const now = Date.now();
  if (now - lastSaveFailureToastAt < SAVE_FAILURE_TOAST_INTERVAL_MS) {
    return;
  }
  lastSaveFailureToastAt = now;

  showTransientToast(
    {
      title: "Changes not saved",
      description:
        "Notiz could not write your notes to disk. Keep the app open and check that the notes folder is available.",
      variant: "error",
      dismissible: true,
    },
    { durationMs: 15000 },
  );
}
