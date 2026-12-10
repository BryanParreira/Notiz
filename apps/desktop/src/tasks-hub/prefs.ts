import { create } from "zustand";

import { type GroupBy, SCOPES, type SortBy, type TaskScope } from "./model";

const STORAGE_KEY = "notiz-tasks-view";

export type TasksView = "list" | "board";

/** A view the person saved from the Tasks toolbar. */
export type SavedTaskView = {
  id: string;
  name: string;
  scope: TaskScope;
  groupBy: GroupBy;
  sortBy: SortBy;
  noteId: string | null;
  query: string;
};

type Prefs = {
  view: TasksView;
  groupBy: GroupBy;
  sortBy: SortBy;
  scope: TaskScope;
  /** Show only the tasks of one note. */
  noteId: string | null;
  query: string;
  /** Group keys folded shut, per grouping ("priority:high"). */
  collapsed: string[];
  savedViews: SavedTaskView[];
  /** The saved view being shown, if any. */
  savedViewId: string | null;
  /** The new-task row is open. Not saved. */
  composing: boolean;
};

const GROUPS: readonly GroupBy[] = [
  "priority",
  "due",
  "note",
  "status",
  "none",
];
const SORTS: readonly SortBy[] = ["due", "priority", "title", "note"];

const DEFAULTS: Prefs = {
  view: "list",
  groupBy: "priority",
  sortBy: "due",
  scope: "all",
  noteId: null,
  query: "",
  collapsed: [],
  savedViews: [],
  savedViewId: null,
  composing: false,
};

function pick<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function load(): Prefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Prefs>;
    return {
      ...DEFAULTS,
      view: parsed.view === "board" ? "board" : "list",
      groupBy: pick(parsed.groupBy, GROUPS, DEFAULTS.groupBy),
      sortBy: pick(parsed.sortBy, SORTS, DEFAULTS.sortBy),
      scope: pick(parsed.scope, SCOPES, DEFAULTS.scope),
      collapsed: Array.isArray(parsed.collapsed)
        ? parsed.collapsed.filter((key) => typeof key === "string")
        : [],
      savedViews: Array.isArray(parsed.savedViews)
        ? parsed.savedViews.filter(
            (view): view is SavedTaskView =>
              !!view && typeof view.id === "string" && !!view.name,
          )
        : [],
    };
  } catch {
    return DEFAULTS;
  }
}

type Actions = {
  set: (next: Partial<Prefs>) => void;
  /** Opens one of the built-in views and clears the note filter. */
  openScope: (scope: TaskScope) => void;
  openNote: (noteId: string) => void;
  toggleGroup: (key: string) => void;
  saveView: (name: string) => void;
  openSavedView: (id: string) => void;
  deleteSavedView: (id: string) => void;
};

export const useTasksPrefs = create<Prefs & Actions>((set, get) => {
  const persist = () => {
    const { view, groupBy, sortBy, scope, collapsed, savedViews } = get();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ view, groupBy, sortBy, scope, collapsed, savedViews }),
      );
    } catch {
      // Storage can be full or blocked; the view still works.
    }
  };
  const update = (next: Partial<Prefs>) => {
    set(next);
    persist();
  };

  return {
    ...load(),
    set: update,
    openScope: (scope) =>
      update({ scope, noteId: null, savedViewId: null, query: "" }),
    openNote: (noteId) =>
      update({ noteId, scope: "all", savedViewId: null, query: "" }),
    toggleGroup: (key) => {
      const { collapsed } = get();
      update({
        collapsed: collapsed.includes(key)
          ? collapsed.filter((k) => k !== key)
          : [...collapsed, key],
      });
    },
    saveView: (name) => {
      const { scope, groupBy, sortBy, noteId, query, savedViews } = get();
      const view: SavedTaskView = {
        id: `view-${Date.now().toString(36)}`,
        name: name.trim(),
        scope,
        groupBy,
        sortBy,
        noteId,
        query,
      };
      update({ savedViews: [...savedViews, view], savedViewId: view.id });
    },
    openSavedView: (id) => {
      const view = get().savedViews.find((v) => v.id === id);
      if (!view) return;
      update({
        savedViewId: id,
        scope: view.scope,
        groupBy: view.groupBy,
        sortBy: view.sortBy,
        noteId: view.noteId,
        query: view.query,
      });
    },
    deleteSavedView: (id) => {
      const { savedViews, savedViewId } = get();
      update({
        savedViews: savedViews.filter((v) => v.id !== id),
        savedViewId: savedViewId === id ? null : savedViewId,
      });
    },
  };
});
