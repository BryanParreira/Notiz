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
export type GroupBy = "due" | "note" | "priority" | "status";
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
): TaskGroup[] {
  const sorted = [...items].sort(compareTasks);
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
        return [];
    }
  })();
  for (const key of order) groups.set(key, []);

  for (const task of sorted) {
    const key =
      groupBy === "due"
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

export function filterTasks(
  items: TaskItem[],
  { showDone, query }: { showDone: boolean; query: string },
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
