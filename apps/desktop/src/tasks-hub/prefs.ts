import { create } from "zustand";

import type { GroupBy } from "./model";

const STORAGE_KEY = "notiz-tasks-view";

export type TasksView = "list" | "board";

type Prefs = { view: TasksView; groupBy: GroupBy; showDone: boolean };

const DEFAULTS: Prefs = { view: "list", groupBy: "due", showDone: false };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      view: parsed.view === "board" ? "board" : "list",
      groupBy:
        parsed.groupBy === "note" ||
        parsed.groupBy === "priority" ||
        parsed.groupBy === "status"
          ? parsed.groupBy
          : "due",
      showDone: parsed.showDone === true,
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
      const { view, groupBy, showDone } = get();
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ view, groupBy, showDone }),
        );
      } catch {
        // Storage can be full or blocked; the view still works.
      }
    },
  }),
);
