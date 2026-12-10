import { create } from "zustand";

import type { NoteGroup, NoteSort } from "./list-model";

const STORAGE_KEY = "notiz-notes-list";

type Prefs = { sort: NoteSort; group: NoteGroup };

function load(): Prefs {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<Prefs>;
    return {
      sort:
        parsed.sort === "oldest" || parsed.sort === "title"
          ? parsed.sort
          : "newest",
      group:
        parsed.group === "month" ||
        parsed.group === "folder" ||
        parsed.group === "none"
          ? parsed.group
          : "day",
    };
  } catch {
    return { sort: "newest", group: "day" };
  }
}

export const useNotesListPrefs = create<
  Prefs & { set: (next: Partial<Prefs>) => void }
>((set, get) => ({
  ...load(),
  set: (next) => {
    set(next);
    const { sort, group } = get();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sort, group }));
    } catch {
      // Preferences then last until restart.
    }
  },
}));
