import { createStore } from "tinybase";
import { describe, expect, test } from "vitest";

import { appendToDailyNote } from "./append";

import type * as main from "~/store/tinybase/store/main";

function makeStore() {
  const store = createStore();
  store.setValue("user_id", "user-1");
  return store as unknown as main.Store;
}

function read(store: main.Store, sessionId: string) {
  return String(store.getCell("sessions", sessionId, "raw_md"));
}

describe("appendToDailyNote", () => {
  test("creates a visible note for the day with the added line", () => {
    const store = makeStore();

    const id = appendToDailyNote(
      store,
      "2026-11-04",
      "**9:41 PM** call the dentist",
    );

    expect(store.getCell("sessions", id, "title")).toBe("Captured Nov 4, 2026");
    expect(read(store, id)).toContain("call the dentist");
    expect(JSON.parse(read(store, id)).content[0].type).toBe("heading");
  });

  test("appends to the same note without dropping anything", () => {
    const store = makeStore();

    const first = appendToDailyNote(store, "2026-11-04", "first thought");
    const second = appendToDailyNote(store, "2026-11-04", "second thought");

    expect(second).toBe(first);
    expect(store.getRowIds("sessions")).toHaveLength(1);
    const text = read(store, first);
    expect(text.indexOf("first thought")).toBeGreaterThan(-1);
    expect(text.indexOf("second thought")).toBeGreaterThan(
      text.indexOf("first thought"),
    );
  });

  test("a checkbox line becomes a real task item", () => {
    const store = makeStore();

    const id = appendToDailyNote(
      store,
      "2026-11-04",
      "- [ ] Reply to Sam: Invoice",
    );

    expect(read(store, id)).toContain("taskItem");
    expect(read(store, id)).toContain("Reply to Sam: Invoice");
  });

  test("different days stay separate", () => {
    const store = makeStore();

    const today = appendToDailyNote(store, "2026-11-04", "today only");
    const next = appendToDailyNote(store, "2026-11-05", "tomorrow only");

    expect(next).not.toBe(today);
    expect(read(store, today)).not.toContain("tomorrow only");
    expect(read(store, next)).not.toContain("today only");
  });
});
