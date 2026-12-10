import { describe, expect, it } from "vitest";

import {
  dueBucket,
  filterTasks,
  groupTasks,
  rowsToItems,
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
    expect(triageTasks(tasks, now).map((t) => t.id)).toEqual([
      "late",
      "today",
    ]);
  });
});
