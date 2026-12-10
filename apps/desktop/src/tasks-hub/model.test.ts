import { describe, expect, it } from "vitest";

import {
  dueBucket,
  filterTasks,
  groupTasks,
  notesWithTasks,
  overdueIds,
  rangeIds,
  sortTasks,
  rowsToItems,
  scopeCounts,
  scopeTasks,
  type TaskItem,
  triageTasks,
} from "./model";

const now = new Date(2026, 11, 10, 9, 0); // Thursday

function task(partial: Partial<TaskItem> & { id: string }): TaskItem {
  return {
    text: partial.id,
    status: "todo",
    priority: "",
    dueDate: null,
    sourceId: "s1",
    sourceType: "session",
    sourceOrder: 0,
    sourceTitle: "Note",
    ...partial,
  };
}

describe("rowsToItems", () => {
  it("keeps tasks whose note exists and normalizes fields", () => {
    const items = rowsToItems(
      {
        a: {
          source_type: "session",
          source_id: "s1",
          text_preview: " Call Ana ",
          status: "in_progress",
          priority: "high",
          due_date: "2026-12-11",
          source_order: 2,
        },
        b: { source_type: "session", source_id: "gone", text_preview: "x" },
        c: { source_type: "session", source_id: "s1", text_preview: "" },
        d: {
          source_type: "session",
          source_id: "s1",
          text_preview: "Odd",
          status: "weird",
          priority: "max",
        },
      },
      (id) => (id === "s1" ? "Weekly sync" : null),
    );
    expect(items.map((item) => item.id)).toEqual(["a", "d"]);
    expect(items[0]).toMatchObject({
      text: "Call Ana",
      status: "in_progress",
      priority: "high",
      dueDate: "2026-12-11",
      sourceTitle: "Weekly sync",
      sourceOrder: 2,
    });
    expect(items[1]).toMatchObject({ status: "todo", priority: "" });
  });
});

describe("dueBucket", () => {
  it("sorts dates into buckets relative to today", () => {
    expect(dueBucket("2026-12-09", now)).toBe("overdue");
    expect(dueBucket("2026-12-10", now)).toBe("today");
    expect(dueBucket("2026-12-11", now)).toBe("tomorrow");
    expect(dueBucket("2026-12-15", now)).toBe("this_week");
    expect(dueBucket("2027-01-30", now)).toBe("later");
    expect(dueBucket(null, now)).toBe("none");
    expect(dueBucket("not a date", now)).toBe("none");
  });
});

describe("groupTasks", () => {
  const tasks = [
    task({ id: "late", dueDate: "2026-12-01" }),
    task({ id: "none-low", priority: "low" }),
    task({ id: "none-urgent", priority: "urgent", sourceId: "s2" }),
    task({ id: "today", dueDate: "2026-12-10", status: "in_progress" }),
  ];

  it("groups by due date in a fixed order and sorts inside groups", () => {
    const groups = groupTasks(tasks, "due", now);
    expect(groups.map((group) => group.key)).toEqual([
      "overdue",
      "today",
      "none",
    ]);
    expect(groups[2].tasks.map((item) => item.id)).toEqual([
      "none-urgent",
      "none-low",
    ]);
  });

  it("groups by priority, status and note", () => {
    expect(groupTasks(tasks, "priority", now).map((g) => g.key)).toEqual([
      "urgent",
      "low",
      "",
    ]);
    expect(groupTasks(tasks, "status", now).map((g) => g.key)).toEqual([
      "todo",
      "in_progress",
    ]);
    expect(groupTasks(tasks, "note", now).map((g) => g.key)).toEqual([
      "s1",
      "s2",
    ]);
  });
});

describe("filters", () => {
  it("hides done tasks and matches text or note title", () => {
    const tasks = [
      task({ id: "a", text: "Send invoice" }),
      task({ id: "b", status: "done" }),
      task({ id: "c", sourceTitle: "Invoices 2026" }),
    ];
    expect(
      filterTasks(tasks, { showDone: false, query: "" }).map((t) => t.id),
    ).toEqual(["a", "c"]);
    expect(
      filterTasks(tasks, { showDone: true, query: "invoice" }).map((t) => t.id),
    ).toEqual(["a", "c"]);
  });

  it("triage keeps open overdue and today tasks", () => {
    const tasks = [
      task({ id: "late", dueDate: "2026-12-01" }),
      task({ id: "today", dueDate: "2026-12-10" }),
      task({ id: "done", dueDate: "2026-12-10", status: "done" }),
      task({ id: "later", dueDate: "2026-12-20" }),
      task({ id: "none" }),
    ];
    expect(triageTasks(tasks, now).map((t) => t.id)).toEqual(["late", "today"]);
  });
});

describe("scopes", () => {
  const tasks = [
    task({ id: "late", dueDate: "2026-12-08" }),
    task({ id: "today", dueDate: "2026-12-10" }),
    task({ id: "soon", dueDate: "2026-12-12" }),
    task({ id: "far", dueDate: "2027-01-20" }),
    task({ id: "undated" }),
    task({ id: "finished", status: "done", dueDate: "2026-12-10" }),
    task({ id: "finished-late", status: "done", dueDate: "2026-12-01" }),
  ];
  const ids = (list: { id: string }[]) => list.map((t) => t.id);

  it("filters open tasks by date", () => {
    expect(ids(scopeTasks(tasks, "today", now))).toEqual(["late", "today"]);
    expect(ids(scopeTasks(tasks, "upcoming", now))).toEqual(["soon"]);
    expect(ids(scopeTasks(tasks, "overdue", now))).toEqual(["late"]);
    expect(ids(scopeTasks(tasks, "no_date", now))).toEqual(["undated"]);
    expect(scopeTasks(tasks, "all", now)).toHaveLength(5);
    expect(ids(scopeTasks(tasks, "done", now))).toEqual([
      "finished",
      "finished-late",
    ]);
  });

  it("keeps done tasks of the same dates for the board", () => {
    expect(ids(scopeTasks(tasks, "today", now, { keepDone: true }))).toEqual([
      "late",
      "today",
      "finished",
      "finished-late",
    ]);
    expect(ids(scopeTasks(tasks, "overdue", now, { keepDone: true }))).toEqual([
      "late",
    ]);
  });

  it("counts each view", () => {
    expect(scopeCounts(tasks, now)).toEqual({
      today: 2,
      upcoming: 1,
      overdue: 1,
      no_date: 1,
      all: 5,
      everything: 7,
      done: 2,
    });
    expect(overdueIds(tasks, now)).toEqual(["late"]);
  });

  it("selects a range in either direction", () => {
    const order = ["a", "b", "c", "d"];
    expect(rangeIds(order, "b", "d")).toEqual(["b", "c", "d"]);
    expect(rangeIds(order, "d", "b")).toEqual(["b", "c", "d"]);
    expect(rangeIds(order, "x", "c")).toEqual(["c"]);
  });
});

describe("sorting and notes", () => {
  const tasks = [
    task({
      id: "b",
      text: "beta",
      priority: "low",
      sourceId: "n2",
      sourceTitle: "Zeta",
    }),
    task({
      id: "a",
      text: "Alpha",
      priority: "urgent",
      sourceId: "n1",
      sourceTitle: "Alpha note",
    }),
    task({
      id: "c",
      text: "gamma",
      status: "done",
      sourceId: "n1",
      sourceTitle: "Alpha note",
    }),
  ];
  it("sorts by name and priority", () => {
    expect(sortTasks(tasks, "title").map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(sortTasks(tasks, "priority").map((t) => t.id)[0]).toBe("a");
  });
  it("lists notes with open tasks", () => {
    expect(notesWithTasks(tasks)).toEqual([
      { id: "n1", title: "Alpha note", open: 1 },
      { id: "n2", title: "Zeta", open: 1 },
    ]);
  });
});
