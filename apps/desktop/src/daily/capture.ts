import { appendToDailyNote } from "./append";
import { todayKey } from "./open-daily-tab";

import type * as main from "~/store/tinybase/store/main";
import { addQuickTask } from "~/tasks-hub/quick-add";
import { parseQuickTask } from "~/tasks-hub/quick-parse";

type Indexes = Parameters<typeof addQuickTask>[1];

// "[] call Sam fri" or "todo call Sam" become tasks; anything else is a note.
export const TASK_PREFIX = /^(\[\s?\]|-\s\[\s?\]|todo:?|task:?)\s+/i;

export function isTaskCapture(text: string) {
  return TASK_PREFIX.test(text);
}

/**
 * Saves one captured line. Lines starting with [] become tasks (with dates
 * like "fri" read); anything else is added to today's note with the time.
 */
export async function captureLine(
  store: main.Store,
  indexes: Indexes | undefined,
  input: string,
  options: { asTask?: boolean } = {},
): Promise<"task" | "note" | null> {
  const text = input.trim();
  if (!text) return null;

  const asTask = options.asTask || isTaskCapture(text);
  if (asTask && indexes) {
    const parsed = parseQuickTask(text.replace(TASK_PREFIX, ""));
    if (!parsed.text) return null;
    await addQuickTask(store, indexes, parsed);
    return "task";
  }

  const time = new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
  await appendToDailyNote(store, todayKey(), `**${time}** ${text}`);
  return "note";
}
