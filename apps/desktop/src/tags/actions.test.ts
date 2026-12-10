import { createMergeableStore } from "tinybase/with-schemas";
import { describe, expect, it } from "vitest";

import { SCHEMA } from "@notiz/store";

import {
  addTagToSession,
  countTags,
  listSessionTags,
  normalizeTagName,
  removeTagFromSession,
  sessionIdsWithTag,
} from "./actions";

function makeStore() {
  const store = createMergeableStore()
    .setTablesSchema(SCHEMA.table)
    .setValuesSchema(SCHEMA.value);
  store.setRow("sessions", "s1", { user_id: "u1", title: "One" });
  store.setRow("sessions", "s2", { user_id: "u1", title: "Two" });
  return store;
}

describe("normalizeTagName", () => {
  it("trims, drops a leading #, lowercases and joins words", () => {
    expect(normalizeTagName("  #Q3 Launch ")).toBe("q3-launch");
    expect(normalizeTagName("a,b:c")).toBe("abc");
    expect(normalizeTagName("   ")).toBe("");
  });
});

describe("tag actions", () => {
  it("adds, lists and removes tags on a note", () => {
    const store = makeStore();
    expect(addTagToSession(store, "s1", "#Work")).toBe("work");
    addTagToSession(store, "s1", "ideas");
    addTagToSession(store, "s2", "work");

    expect(listSessionTags(store, "s1")).toEqual(["ideas", "work"]);
    expect(store.getRow("mapping_tag_session", "s1:work")).toMatchObject({
      tag_id: "work",
      session_id: "s1",
      user_id: "u1",
    });

    removeTagFromSession(store, "s1", "work");
    expect(listSessionTags(store, "s1")).toEqual(["ideas"]);
    expect(store.hasRow("tags", "work")).toBe(true);

    removeTagFromSession(store, "s2", "work");
    expect(store.hasRow("tags", "work")).toBe(false);
  });

  it("ignores empty names", () => {
    const store = makeStore();
    expect(addTagToSession(store, "s1", " # ")).toBeNull();
    expect(store.getRowIds("tags")).toEqual([]);
  });

  it("counts tags and finds notes by tag", () => {
    const mappings = {
      "s1:work": { tag_id: "work", session_id: "s1" },
      "s2:work": { tag_id: "work", session_id: "s2" },
      "s1:ideas": { tag_id: "ideas", session_id: "s1" },
      "gone:old": { tag_id: "old", session_id: "gone" },
    };
    expect(countTags(mappings, new Set(["s1", "s2"]))).toEqual([
      { name: "work", count: 2 },
      { name: "ideas", count: 1 },
    ]);
    expect([...sessionIdsWithTag(mappings, "work")].sort()).toEqual([
      "s1",
      "s2",
    ]);
  });
});
