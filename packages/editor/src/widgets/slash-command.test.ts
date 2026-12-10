import { describe, expect, it } from "vitest";

import { buildSections, fuzzyScore, SLASH_COMMANDS } from "./slash-command";

describe("fuzzyScore", () => {
  it("ranks prefixes over word starts over scattered letters", () => {
    const prefix = fuzzyScore("head", "heading 2")!;
    const word = fuzzyScore("list", "bullet list")!;
    const scattered = fuzzyScore("hd2", "heading 2")!;
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(scattered);
    expect(fuzzyScore("xyz", "heading 2")).toBeNull();
  });
});

describe("buildSections", () => {
  it("groups everything, recent first, when nothing is typed", () => {
    const sections = buildSections("", SLASH_COMMANDS, ["table", "nope"]);
    expect(sections.map((s) => s.title)).toEqual([
      "Recent",
      "Text",
      "Lists",
      "Blocks",
      "Insert",
    ]);
    expect(sections[0].items.map((i) => i.id)).toEqual(["table"]);
  });

  it("ranks matches when typing", () => {
    const [results] = buildSections("todo", SLASH_COMMANDS);
    expect(results.items[0].id).toBe("taskList");
    expect(buildSections("h2", SLASH_COMMANDS)[0].items[0].id).toBe("heading2");
    expect(buildSections("qqq", SLASH_COMMANDS)).toEqual([]);
  });

  it("keeps search-only items out of the default list", () => {
    const hidden = {
      ...SLASH_COMMANDS[0],
      id: "x",
      label: "Weekly review",
      searchOnly: true,
    };
    const all = [...SLASH_COMMANDS, hidden];
    expect(
      buildSections("", all)
        .flatMap((s) => s.items)
        .some((i) => i.id === "x"),
    ).toBe(false);
    expect(buildSections("weekly", all)[0].items[0].id).toBe("x");
  });
});
