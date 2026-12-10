import { describe, expect, it } from "vitest";

import { contactMatches, noteMatches, parseQuery, type NoteFacts } from "./parse";

const now = new Date(2026, 11, 10, 15, 0);

describe("parseQuery", () => {
  it("pulls operators out and keeps the rest as text", () => {
    const q = parseQuery(
      'budget tag:Work #q4 in:"Client A" type:note is:open after:2026-11-01 before:today',
      now,
    );
    expect(q.text).toBe("budget");
    expect(q.tags).toEqual(["work", "q4"]);
    expect(q.folders).toEqual(["client a"]);
    expect(q.types).toEqual(["note"]);
    expect(q.states).toEqual(["open"]);
    expect(q.after).toEqual(new Date(2026, 10, 1));
    expect(q.before).toEqual(new Date(2026, 11, 10));
    expect(q.hasOperators).toBe(true);
  });

  it("leaves unknown or empty operators as text", () => {
    const q = parseQuery("re: invoice foo:bar type:spaceship after:soon", now);
    expect(q.text).toBe("re: invoice foo:bar type:spaceship after:soon");
    expect(q.hasOperators).toBe(false);
  });

  it("understands relative dates", () => {
    expect(parseQuery("after:7d", now).after).toEqual(new Date(2026, 11, 3));
    expect(parseQuery("before:2026-12", now).before).toEqual(
      new Date(2026, 11, 1),
    );
  });
});

describe("noteMatches", () => {
  const facts: NoteFacts = {
    createdAt: new Date(2026, 11, 5, 10).toISOString(),
    folderId: "Clients/Acme",
    tags: ["work", "q4"],
    openTasks: 2,
    doneTasks: 1,
  };

  it("checks every operator", () => {
    expect(noteMatches(facts, parseQuery("tag:work in:acme is:open", now))).toBe(
      true,
    );
    expect(noteMatches(facts, parseQuery("tag:home", now))).toBe(false);
    expect(noteMatches(facts, parseQuery("in:personal", now))).toBe(false);
    expect(noteMatches(facts, parseQuery("is:done", now))).toBe(false);
    expect(noteMatches(facts, parseQuery("after:2026-12-05", now))).toBe(true);
    expect(noteMatches(facts, parseQuery("before:2026-12-05", now))).toBe(false);
    expect(noteMatches(facts, parseQuery("type:person", now))).toBe(false);
  });

  it("is:done means every task is done", () => {
    expect(
      noteMatches(
        { ...facts, openTasks: 0 },
        parseQuery("is:done", now),
      ),
    ).toBe(true);
  });

  it("keeps people out of note-only searches", () => {
    expect(contactMatches("person", parseQuery("ana", now))).toBe(true);
    expect(contactMatches("person", parseQuery("type:company", now))).toBe(
      false,
    );
    expect(contactMatches("company", parseQuery("tag:work", now))).toBe(false);
  });
});
