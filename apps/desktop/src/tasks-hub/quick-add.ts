import { parseJsonContent } from "@notiz/editor/markdown";
import { extractTasksFromContent, type TaskSource } from "@notiz/editor/tasks";

import type { QuickTask } from "./quick-parse";

import { appendToDailyNote } from "~/daily/append";
import { todayKey } from "~/daily/open-daily-tab";
import { createStoreBackedTaskStorage } from "~/editor-bridge/task-storage";
import type * as main from "~/store/tinybase/store/main";

type Indexes = Parameters<typeof createStoreBackedTaskStorage>[1];

// Markdown would turn these into links, headings or formatting.
function escapeMarkdown(text: string) {
  return text.replace(/([\\`*_[\]<>#|])/g, "\\$1");
}

/**
 * Adds a task to today's capture note and writes its row right away, so it
 * shows up in Tasks before the note is ever opened.
 */
export async function addQuickTask(
  store: main.Store,
  indexes: Indexes,
  task: QuickTask,
): Promise<string | null> {
  const sessionId = await appendToDailyNote(
    store,
    todayKey(),
    `- [ ] ${escapeMarkdown(task.text)}`,
  );
  const source: TaskSource = { type: "session_raw_note", id: sessionId };
  const storage = createStoreBackedTaskStorage(store, indexes);
  const previous = new Map(
    storage.getTasksForSource(source).map((record) => [record.taskId, record]),
  );
  const content = parseJsonContent(
    store.getCell("sessions", sessionId, "raw_md") as string | undefined,
  );
  const records = extractTasksFromContent(content, source, previous);
  storage.upsertTasksForSource(source, records);

  const added = records.filter((record) => !previous.has(record.taskId)).pop();
  if (!added) return null;
  store.transaction(() => {
    if (task.due) store.setCell("tasks", added.taskId, "due_date", task.due);
    if (task.priority) {
      store.setCell("tasks", added.taskId, "priority", task.priority);
    }
  });
  return added.taskId;
}
