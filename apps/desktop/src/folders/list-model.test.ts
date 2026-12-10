import { describe, expect, it } from "vitest";

import { groupNotes, type ListNote, sortNotes } from "./list-model";

const labels = {
  today: "Today",
  yesterday: "Yesterday",
  noFolder: "No folder",
  all: "All",
};
const note = (
  id: string,
  title: string,
  date: Date,
  folderId = "",
): ListNote => ({
  id,
  title,
  folderId,
  createdAt: date,
});

const notes = [
  note("a", "beta", new Date(2026, 10, 3), "Work"),
  note("b", "Alpha", new Date(2026, 11, 1)),
  note("c", "", new Date(2026, 11, 2), "Home"),
  note("d", "item 10", new Date(2026, 9, 1), "Work"),
  note("e", "item 9", new Date(2026, 9, 2), "Work"),
];

describe("notes list toolbar", () => {
  it("sorts by date either way, or by title with untitled last", () => {
    expect(sortNotes(notes, "newest").map((n) => n.id)).toEqual([
      "c",
      "b",
      "a",
      "e",
      "d",
    ]);
    expect(sortNotes(notes, "oldest").map((n) => n.id)).toEqual([
      "d",
      "e",
      "a",
      "b",
      "c",
    ]);
    expect(sortNotes(notes, "title").map((n) => n.id)).toEqual([
      "b",
      "a",
      "e",
      "d",
      "c",
    ]);
  });

  it("groups by month and by folder", () => {
    const sorted = sortNotes(notes, "newest");
    expect(groupNotes(sorted, "month", labels).map((g) => g.label)).toEqual([
      "December 2026",
      "November 2026",
      "October 2026",
    ]);
    expect(groupNotes(sorted, "folder", labels).map((g) => g.label)).toEqual([
      "Home",
      "Work",
      "No folder",
    ]);
    expect(groupNotes(sorted, "none", labels)).toHaveLength(1);
  });
});
