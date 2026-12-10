import { EditorState, TextSelection } from "prosemirror-state";
import { describe, expect, it } from "vitest";

import { schema } from "../note/schema";
import { filterSnippets, findSnippetTrigger } from "./snippet-menu";

function stateWithText(text: string) {
  const doc = schema.node("doc", null, [
    schema.node("paragraph", null, text ? [schema.text(text)] : []),
  ]);
  const state = EditorState.create({ schema, doc });
  // Cursor at the end of the paragraph's text.
  const end = 1 + text.length;
  return state.apply(
    state.tr.setSelection(TextSelection.create(state.doc, end)),
  );
}

describe("findSnippetTrigger", () => {
  it("opens after ; at the start of a line or after a space", () => {
    expect(findSnippetTrigger(stateWithText(";stand"))).toEqual({
      query: "stand",
      from: 1,
      to: 7,
    });
    expect(findSnippetTrigger(stateWithText("notes ;1"))?.query).toBe("1");
  });

  it("stays closed inside words and for a ; followed by a space", () => {
    expect(findSnippetTrigger(stateWithText("a;b"))).toBeNull();
    expect(findSnippetTrigger(stateWithText("done; then"))).toBeNull();
    expect(findSnippetTrigger(stateWithText("plain text"))).toBeNull();
  });
});

describe("filterSnippets", () => {
  const items = [
    { id: "a", label: "Standup" },
    { id: "b", label: "1:1 agenda" },
    { id: "c", label: "Weekly review" },
  ];

  it("matches by label, ignoring case", () => {
    expect(filterSnippets(items, "STAND").map((item) => item.id)).toEqual([
      "a",
    ]);
    expect(filterSnippets(items, "").length).toBe(3);
  });
});
