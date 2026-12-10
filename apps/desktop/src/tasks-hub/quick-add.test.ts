import { createIndexes, createStore } from "tinybase";
import { describe, expect, test, vi } from "vitest";

import { addQuickTask } from "./quick-add";

import type * as main from "~/store/tinybase/store/main";

vi.mock("~/store/tinybase/persister/session/hydrate", () => ({
  hydrateSessionContent: vi.fn(),
}));

function setup() {
  const store = createStore();
  store.setValue("user_id", "user-1");
  const indexes = createIndexes(store).setIndexDefinition(
    "tasksBySource",
    "tasks",
    (getCell) => `${getCell("source_type")}:${getCell("source_id")}`,
    "source_order",
  );
  return { store: store as unknown as main.Store, indexes: indexes as never };
}

describe("addQuickTask", () => {
  test("adds the task to today's capture note with its date and priority", async () => {
    const { store, indexes } = setup();

    const first = await addQuickTask(store, indexes, {
      text: "Send invoice",
      due: "2026-12-11",
      priority: "high",
    });
    const second = await addQuickTask(store, indexes, {
      text: "Call #3 [urgent]",
      due: null,
      priority: "",
    });

    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(store.getRowIds("sessions")).toHaveLength(1);
    expect(store.getRow("tasks", first!)).toMatchObject({
      text_preview: "Send invoice",
      status: "todo",
      due_date: "2026-12-11",
      priority: "high",
      source_type: "session_raw_note",
      source_order: 0,
    });
    expect(store.getRow("tasks", second!)).toMatchObject({
      text_preview: "Call #3 [urgent]",
      due_date: "",
      source_order: 1,
    });
    // The first task keeps its date when the second one is added.
    expect(store.getCell("tasks", first!, "due_date")).toBe("2026-12-11");
  });
});
