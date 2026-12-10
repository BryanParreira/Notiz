import { create } from "zustand";

import { type GroupBy, SCOPES, type TaskScope } from "./model";

const STORAGE_KEY = "notiz-tasks-view";

export type TasksView = "list" | "board";

type Prefs = { view: TasksView; groupBy: GroupBy; scope: TaskScope };

const DEFAULTS: Prefs = { view: "list", groupBy: "due", scope: "all" };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Prefs> & { showDone?: unknown };
    return {
      view: parsed.view === "board" ? "board" : "list",
      groupBy:
        parsed.groupBy === "note" ||
        parsed.groupBy === "priority" ||
        parsed.groupBy === "status"
          ? parsed.groupBy
          : "due",
      scope: SCOPES.includes(parsed.scope as TaskScope)
        ? (parsed.scope as TaskScope)
        : "all",
    };
  } catch {
    return DEFAULTS;
  }
}

export const useTasksPrefs = create<Prefs & { set: (next: Partial<Prefs>) => void }>(
  (set, get) => ({
    ...load(),
    set: (next) => {
      set(next);
      const { view, groupBy, scope } = get();
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ view, groupBy, scope }),
        );
      } catch {
        // Storage can be full or blocked; the view still works.
      }
    },
  }),
);
