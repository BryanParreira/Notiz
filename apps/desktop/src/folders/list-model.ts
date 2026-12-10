import { format, isToday, isYesterday } from "date-fns";

export type NoteSort = "newest" | "oldest" | "title";
export type NoteGroup = "day" | "month" | "folder" | "none";

export type ListNote = {
  id: string;
  title: string;
  folderId: string;
  createdAt: Date;
};

export function sortNotes<T extends ListNote>(notes: T[], sort: NoteSort): T[] {
  const sorted = [...notes];
  if (sort === "title") {
    sorted.sort(
      (a, b) =>
        (a.title || "￿").localeCompare(b.title || "￿", undefined, {
          sensitivity: "base",
          numeric: true,
        }) || b.createdAt.getTime() - a.createdAt.getTime(),
    );
  } else {
    const sign = sort === "oldest" ? 1 : -1;
    sorted.sort(
      (a, b) => sign * (a.createdAt.getTime() - b.createdAt.getTime()),
    );
  }
  return sorted;
}

export function groupLabel(
  note: ListNote,
  group: NoteGroup,
  labels: { today: string; yesterday: string; noFolder: string; all: string },
): string {
  switch (group) {
    case "day":
      return isToday(note.createdAt)
        ? labels.today
        : isYesterday(note.createdAt)
          ? labels.yesterday
          : format(note.createdAt, "EEE, MMM d");
    case "month":
      return format(note.createdAt, "MMMM yyyy");
    case "folder":
      return note.folderId || labels.noFolder;
    case "none":
      return labels.all;
  }
}

/**
 * Groups already-sorted notes. Day and month groups follow the sort order;
 * folder groups are alphabetical with unfiled notes last.
 */
export function groupNotes<T extends ListNote>(
  notes: T[],
  group: NoteGroup,
  labels: { today: string; yesterday: string; noFolder: string; all: string },
): { label: string; notes: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const note of notes) {
    const label = groupLabel(note, group, labels);
    const list = groups.get(label);
    if (list) list.push(note);
    else groups.set(label, [note]);
  }
  const result = [...groups.entries()].map(([label, items]) => ({
    label,
    notes: items,
  }));
  if (group === "folder") {
    result.sort((a, b) =>
      a.label === labels.noFolder
        ? 1
        : b.label === labels.noFolder
          ? -1
          : a.label.localeCompare(b.label),
    );
  }
  return result;
}
