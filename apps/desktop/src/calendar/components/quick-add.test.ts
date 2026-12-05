import { createStore } from "tinybase";
import { describe, expect, it, vi } from "vitest";

import { addCreatedEvent, withTime } from "./quick-add";

vi.mock("@notiz/plugin-calendar", () => ({ commands: {} }));
vi.mock("./context", () => ({ useSync: () => ({}) }));
vi.mock("~/sidebar/toast/transient", () => ({ showTransientToast: vi.fn() }));
vi.mock("~/store/tinybase/store/main", () => ({}));
vi.mock("~/shared/utils", () => ({ id: () => "row-1" }));

describe("withTime", () => {
  const day = new Date(2026, 11, 4, 9, 30);

  it("moves the event to the typed time on the same day", () => {
    expect(withTime(day, "15:45")).toEqual(new Date(2026, 11, 4, 15, 45));
  });

  it("keeps the clicked slot while the field is incomplete", () => {
    expect(withTime(day, "")).toEqual(day);
  });
});

describe("addCreatedEvent", () => {
  const event = {
    tracking_id_event: "apple-1",
    calendar_id: "work",
    title: "Lunch",
    started_at: "2026-12-04T18:00:00.000Z",
    ended_at: "2026-12-04T19:00:00.000Z",
  };

  it("shows the event at once under the id sync will match", () => {
    const store = createStore();
    store.setValue("user_id", "user-1");

    addCreatedEvent(store as never, event);

    expect(store.getRow("events", "row-1")).toMatchObject({
      ...event,
      provider: "apple",
    });
  });

  it("waits for sync when the calendar returned no id", () => {
    const store = createStore();
    store.setValue("user_id", "user-1");

    addCreatedEvent(store as never, { ...event, tracking_id_event: "" });

    expect(store.getRowIds("events")).toEqual([]);
  });
});
