import { useEffect } from "react";

import {
  type NoteEvent,
  type Rule,
  rulesForEvent,
  useAutomations,
} from "./rules";

import { moveNoteToFolder } from "~/folders/actions";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";
import { addTagToSession } from "~/tags/actions";

type Store = NonNullable<ReturnType<typeof main.UI.useStore>>;

function noteTitle(store: Store, sessionId: string) {
  const title = store.getCell("sessions", sessionId, "title");
  return typeof title === "string" && title.trim() ? title.trim() : "Untitled";
}

async function applyRule(store: Store, rule: Rule, sessionId: string) {
  const action = rule.action;
  if (action.kind === "add_tag") {
    // Tags added by a rule don't set off more rules, so rules can't loop.
    const name = addTagToSession(store, sessionId, action.tag);
    if (name) {
      showTransientToast({
        description: `Automation tagged "${noteTitle(store, sessionId)}" #${name}`,
      });
    }
    return;
  }
  const current = String(
    store.getCell("sessions", sessionId, "folder_id") ?? "",
  );
  if (current === action.folder) return;
  const moved = await moveNoteToFolder(sessionId, action.folder);
  if (moved) {
    showTransientToast({
      description: `Automation moved "${noteTitle(store, sessionId)}" to ${action.folder}`,
    });
  }
}

/** Runs the rules an event sets off. Safe to call from any user action. */
export function runAutomations(store: Store | undefined, event: NoteEvent) {
  if (!store || !store.hasRow("sessions", event.sessionId)) return;
  const rules = rulesForEvent(useAutomations.getState().rules, event);
  for (const rule of rules) {
    void applyRule(store, rule, event.sessionId).catch((error) => {
      console.error("[automations] rule failed:", error);
    });
  }
}

function allTasksDone(store: Store, sessionId: string): boolean {
  let total = 0;
  for (const rowId of store.getRowIds("tasks")) {
    if (store.getCell("tasks", rowId, "source_id") !== sessionId) continue;
    total += 1;
    if (store.getCell("tasks", rowId, "status") !== "done") return false;
  }
  return total > 0;
}

/**
 * Watches the store for title and task changes. Loading a note from disk sets
 * cells that had no value before, so only real edits (an old value existed)
 * count; that keeps startup and sync from setting off rules.
 */
export function useAutomationEngine() {
  const store = main.UI.useStore(main.STORE_ID);

  useEffect(() => {
    if (!store) return;
    const timers = new Map<string, number>();
    // The title before the current burst of typing, per note.
    const titleBefore = new Map<string, string>();

    const titleListener = store.addCellListener(
      "sessions",
      null,
      "title",
      (_store, _table, rowId, _cell, _newCell, oldCell) => {
        if (
          oldCell === undefined ||
          useAutomations.getState().rules.length === 0
        ) {
          return;
        }
        if (!titleBefore.has(rowId)) {
          titleBefore.set(rowId, String(oldCell ?? ""));
        }
        const existing = timers.get(rowId);
        if (existing) window.clearTimeout(existing);
        timers.set(
          rowId,
          window.setTimeout(() => {
            const previous = titleBefore.get(rowId) ?? "";
            timers.delete(rowId);
            titleBefore.delete(rowId);
            runAutomations(store, {
              kind: "title_changed",
              sessionId: rowId,
              title: String(store.getCell("sessions", rowId, "title") ?? ""),
              previous,
            });
          }, 1500),
        );
      },
    );

    const taskListener = store.addCellListener(
      "tasks",
      null,
      "status",
      (_store, _table, rowId, _cell, newCell, oldCell) => {
        if (oldCell === undefined || oldCell === "done" || newCell !== "done") {
          return;
        }
        const sessionId = String(
          store.getCell("tasks", rowId, "source_id") ?? "",
        );
        if (sessionId && allTasksDone(store, sessionId)) {
          runAutomations(store, { kind: "all_tasks_done", sessionId });
        }
      },
    );

    return () => {
      store.delListener(titleListener);
      store.delListener(taskListener);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [store]);
}
