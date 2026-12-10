import {
  addDays,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
} from "date-fns";

export type TaskStatus = "todo" | "in_progress" | "done";
export type TaskPriority = "" | "low" | "medium" | "high" | "urgent";
export type GroupBy = "due" | "note" | "priority" | "status" | "none";
export type SortBy = "due" | "priority" | "title" | "note";
export type DueBucket =
  | "overdue"
  | "today"
  | "tomorrow"
  | "this_week"
  | "later"
  | "none";

export const PRIORITIES: readonly Exclude<TaskPriority, "">[] = [
  "urgent",
  "high",
  "medium",
  "low",
];
export const STATUSES: readonly TaskStatus[] = ["todo", "in_progress", "done"];
export const DUE_BUCKETS: readonly DueBucket[] = [
  "overdue",
  "today",
  "tomorrow",
  "this_week",
  "later",
  "none",
];

export type TaskItem = {
  id: string;
  text: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** yyyy-MM-dd or a full ISO string, as the editor stored it. */
  dueDate: string | null;
  sourceId: string;
  sourceType: string;
  sourceOrder: number;
  sourceTitle: string;
};

export type TaskRow = Record<string, unknown>;

export function normalizeStatus(value: unknown): TaskStatus {
  return value === "in_progress" || value === "done" ? value : "todo";
}

export function normalizePriority(value: unknown): TaskPriority {
  return value === "low" ||
    value === "medium" ||
    value === "high" ||
    value === "urgent"
    ? value
    : "";
}

/**
 * Turns rows of the tasks table into items. Tasks whose note was deleted are
 * left out, like Home does, because the row outlives the note.
 */
export function rowsToItems(
  rows: Record<string, TaskRow>,
  noteTitle: (sessionId: string) => string | null,
): TaskItem[] {
  const items: TaskItem[] = [];
  for (const [id, row] of Object.entries(rows)) {
    const sourceType = String(row.source_type ?? "");
    const sourceId = String(row.source_id ?? "");
    let sourceTitle = "";
    if (sourceType.startsWith("session")) {
      const title = noteTitle(sourceId);
      if (title === null) continue;
      sourceTitle = title;
    }
    const text = String(row.text_preview ?? "").trim();
    if (!text) continue;
    const due =
      typeof row.due_date === "string" && row.due_date ? row.due_date : null;
    items.push({
      id,
      text,
      status: normalizeStatus(row.status),
      priority: normalizePriority(row.priority),
      dueDate: due,
      sourceId,
      sourceType,
      sourceOrder: typeof row.source_order === "number" ? row.source_order : 0,
      sourceTitle,
    });
  }
  return items;
}

export function parseDue(value: string | null): Date | null {
  if (!value) return null;
  const date = parseISO(value);
  return isValid(date) ? date : null;
}

export function dueBucket(value: string | null, now: Date): DueBucket {
  const date = parseDue(value);
  if (!date) return "none";
  const days = differenceInCalendarDays(startOfDay(date), startOfDay(now));
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days < 7) return "this_week";
  return "later";
}

/** The date for "today", "tomorrow" and "next week" quick picks. */
export function dueKey(offsetDays: number, now = new Date()): string {
  return format(addDays(now, offsetDays), "yyyy-MM-dd");
}

function priorityRank(priority: TaskPriority) {
  const index = PRIORITIES.indexOf(priority as Exclude<TaskPriority, "">);
  return index === -1 ? PRIORITIES.length : index;
}

/** Earliest due first, then most urgent, then the order inside the note. */
export function compareTasks(a: TaskItem, b: TaskItem): number {
  const da = parseDue(a.dueDate)?.getTime() ?? Number.POSITIVE_INFINITY;
  const db = parseDue(b.dueDate)?.getTime() ?? Number.POSITIVE_INFINITY;
  if (da !== db) return da < db ? -1 : 1;
  const pa = priorityRank(a.priority);
  const pb = priorityRank(b.priority);
  if (pa !== pb) return pa - pb;
  if (a.sourceId !== b.sourceId) return a.sourceId < b.sourceId ? -1 : 1;
  return a.sourceOrder - b.sourceOrder;
}

export type TaskGroup = { key: string; tasks: TaskItem[] };

export function groupTasks(
  items: TaskItem[],
  groupBy: GroupBy,
  now: Date,
  sortBy: SortBy = "due",
): TaskGroup[] {
  const sorted = sortTasks(items, sortBy);
  const groups = new Map<string, TaskItem[]>();
  const order: string[] = (() => {
    switch (groupBy) {
      case "due":
        return [...DUE_BUCKETS];
      case "priority":
        return [...PRIORITIES, ""];
      case "status":
        return [...STATUSES];
      case "note":
      case "none":
        return [];
    }
  })();
  for (const key of order) groups.set(key, []);

  for (const task of sorted) {
    const key =
      groupBy === "none"
        ? "all"
        : groupBy === "due"
          ? dueBucket(task.dueDate, now)
          : groupBy === "priority"
            ? task.priority
            : groupBy === "status"
              ? task.status
              : task.sourceId;
    const list = groups.get(key);
    if (list) list.push(task);
    else groups.set(key, [task]);
  }

  return [...groups.entries()]
    .filter(([, tasks]) => tasks.length > 0)
    .map(([key, tasks]) => ({ key, tasks }));
}

export type TaskScope =
  | "everything"
  | "all"
  | "today"
  | "upcoming"
  | "overdue"
  | "no_date"
  | "done";

export const SCOPES: readonly TaskScope[] = [
  "everything",
  "today",
  "upcoming",
  "overdue",
  "no_date",
  "all",
  "done",
];

function matchesDate(task: TaskItem, scope: TaskScope, now: Date): boolean {
  const bucket = dueBucket(task.dueDate, now);
  switch (scope) {
    case "today":
      return bucket === "today" || bucket === "overdue";
    case "upcoming":
      return bucket === "tomorrow" || bucket === "this_week";
    case "overdue":
      return bucket === "overdue";
    case "no_date":
      return bucket === "none";
    case "all":
    case "everything":
    case "done":
      return true;
  }
}

/**
 * Smart views. Every view but "done" shows open tasks; the board passes
 * keepDone so its Done column still fills with tasks of the same dates.
 */
export function scopeTasks(
  items: TaskItem[],
  scope: TaskScope,
  now: Date,
  { keepDone = false }: { keepDone?: boolean } = {},
): TaskItem[] {
  return items.filter((task) => {
    if (scope === "done") return task.status === "done";
    if (scope === "everything") return true;
    if (task.status === "done") {
      if (!keepDone) return false;
      // Overdue means nothing for a finished task.
      return (
        scope === "all" ||
        (scope !== "overdue" && matchesDate(task, scope, now))
      );
    }
    return matchesDate(task, scope, now);
  });
}

export function scopeCounts(
  items: TaskItem[],
  now: Date,
): Record<TaskScope, number> {
  const counts = Object.fromEntries(SCOPES.map((s) => [s, 0])) as Record<
    TaskScope,
    number
  >;
  for (const task of items) {
    counts.everything += 1;
    if (task.status === "done") {
      counts.done += 1;
      continue;
    }
    counts.all += 1;
    for (const scope of ["today", "upcoming", "overdue", "no_date"] as const) {
      if (matchesDate(task, scope, now)) counts[scope] += 1;
    }
  }
  return counts;
}

export function filterTasks(
  items: TaskItem[],
  { showDone = true, query }: { showDone?: boolean; query: string },
): TaskItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((task) => {
    if (!showDone && task.status === "done") return false;
    if (!needle) return true;
    return (
      task.text.toLowerCase().includes(needle) ||
      task.sourceTitle.toLowerCase().includes(needle)
    );
  });
}

/** Ids of open tasks whose due date has passed. */
export function overdueIds(items: TaskItem[], now: Date): string[] {
  return items
    .filter(
      (task) =>
        task.status !== "done" && dueBucket(task.dueDate, now) === "overdue",
    )
    .map((task) => task.id);
}

/** The ids from one row to another, in list order, for shift-click. */
export function rangeIds(order: string[], from: string, to: string): string[] {
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a === -1 || b === -1) return b === -1 ? [] : [to];
  const [start, end] = a < b ? [a, b] : [b, a];
  return order.slice(start, end + 1);
}

/** Tasks Home asks you to triage: open ones that are overdue or due today. */
export function triageTasks(items: TaskItem[], now: Date): TaskItem[] {
  return items
    .filter((task) => {
      if (task.status === "done") return false;
      const bucket = dueBucket(task.dueDate, now);
      return bucket === "overdue" || bucket === "today";
    })
    .sort(compareTasks);
}

/** Sorts inside a group. Due date sorting is compareTasks. */
export function sortTasks(items: TaskItem[], sortBy: SortBy): TaskItem[] {
  const sorted = [...items];
  switch (sortBy) {
    case "due":
      return sorted.sort(compareTasks);
    case "priority":
      return sorted.sort(
        (a, b) =>
          priorityRank(a.priority) - priorityRank(b.priority) ||
          compareTasks(a, b),
      );
    case "title":
      return sorted.sort(
        (a, b) =>
          a.text.localeCompare(b.text, undefined, { sensitivity: "base" }) ||
          compareTasks(a, b),
      );
    case "note":
      return sorted.sort(
        (a, b) =>
          a.sourceTitle.localeCompare(b.sourceTitle) || compareTasks(a, b),
      );
  }
}

export type NoteWithTasks = { id: string; title: string; open: number };

/** Notes that hold open tasks, most tasks first; the Tasks panel's "Notes". */
export function notesWithTasks(items: TaskItem[]): NoteWithTasks[] {
  const notes = new Map<string, NoteWithTasks>();
  for (const task of items) {
    if (task.status === "done" || !task.sourceType.startsWith("session")) {
      continue;
    }
    const note = notes.get(task.sourceId);
    if (note) note.open += 1;
    else {
      notes.set(task.sourceId, {
        id: task.sourceId,
        title: task.sourceTitle,
        open: 1,
      });
    }
  }
  return [...notes.values()].sort(
    (a, b) => b.open - a.open || a.title.localeCompare(b.title),
  );
}
