import { describe, expect, it } from "vitest";

import { pickSplitPartner, resolveSecondary } from "./split-view";

import type { Tab } from "~/store/zustand/tabs";

const base = { active: false, slotId: "x", pinned: false };
const a = { ...base, type: "sessions", id: "a", state: {} } as unknown as Tab;
const b = { ...base, type: "sessions", id: "b", state: {} } as unknown as Tab;
const inbox = { ...base, type: "inbox" } as Tab;

describe("split view", () => {
  it("pairs the current tab with the one before it, else after", () => {
    expect(pickSplitPartner([a, b, inbox], b)).toBe(a);
    expect(pickSplitPartner([a, b], a)).toBe(b);
    expect(pickSplitPartner([a], a)).toBeNull();
    expect(pickSplitPartner([a, b], null)).toBeNull();
  });

  it("shows the second tab only while it's open and not current", () => {
    expect(resolveSecondary([a, b], a, "sessions-b")).toBe(b);
    expect(resolveSecondary([a, b], b, "sessions-b")).toBeNull();
    expect(resolveSecondary([a], a, "sessions-b")).toBeNull();
    expect(resolveSecondary([a, b], a, null)).toBeNull();
  });
});
