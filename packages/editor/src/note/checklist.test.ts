import {
  EditorState,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { describe, expect, it } from "vitest";

import { json2md, md2json } from "../markdown";
import { taskIdentityPlugin } from "../plugins/task-identity";
import { normalizeTaskContent } from "../tasks";
import { buildKeymap } from "./keymap";
import { schema } from "./schema";

function editor(markdown: string) {
  let state = EditorState.create({
    doc: schema.nodeFromJSON(normalizeTaskContent(md2json(markdown))),
    plugins: [taskIdentityPlugin()],
  });
  const keys = buildKeymap();
  const dispatch = (transaction: Transaction) => {
    state = state.apply(transaction);
  };

  return {
    cursor(after: string, atStart = false) {
      let position = -1;
      state.doc.descendants((node, pos) => {
        if (node.isText && node.text === after) {
          position = atStart ? pos : pos + node.nodeSize;
        }
      });
      dispatch(
        state.tr.setSelection(TextSelection.create(state.doc, position)),
      );
    },
    press(key: string, shiftKey = false) {
      const view = {
        get state() {
          return state;
        },
        dispatch,
        endOfTextblock: () => false,
      } as unknown as EditorView;
      return keys.props.handleKeyDown!.call(keys, view, {
        key,
        shiftKey,
      } as KeyboardEvent);
    },
    type(text: string) {
      dispatch(state.tr.insertText(text));
    },
    markdown: () => json2md(state.doc.toJSON()),
    reload: () => json2md(md2json(json2md(state.doc.toJSON()))),
  };
}

describe("checklists", () => {
  it("nests with Tab, saves the nesting, and outdents with Shift-Tab", () => {
    const note = editor("- [ ] a\n- [ ] b\n- [ ] c");

    note.cursor("b");
    note.press("Tab");
    note.cursor("c");
    note.press("Tab");
    note.press("Tab");

    expect(note.markdown()).toBe("- [ ] a\n\n  - [ ] b\n\n    - [ ] c");
    expect(note.reload()).toBe(note.markdown());

    note.press("Tab", true);
    expect(note.markdown()).toBe("- [ ] a\n\n  - [ ] b\n\n  - [ ] c");
  });

  it("keeps focus when the first item cannot be nested", () => {
    const note = editor("- [ ] a");

    note.cursor("a");

    expect(note.press("Tab")).toBe(true);
    expect(note.markdown()).toBe("- [ ] a");
  });

  it("starts an unchecked line after a checked one", () => {
    const note = editor("- [x] a");

    note.cursor("a");
    note.press("Enter");
    note.type("b");

    expect(note.markdown()).toBe("- [x] a\n\n- [ ] b");
  });

  it("adds a subtask on Enter at the end of a parent", () => {
    const note = editor("- [x] a\n\n  - [ ] b");

    note.cursor("a");
    note.press("Enter");
    note.type("new");

    expect(note.markdown()).toBe("- [x] a\n\n  - [ ] new\n\n  - [ ] b");
  });

  it("outdents on Enter on an empty subtask", () => {
    const note = editor("- [ ] a\n\n  - [ ] b");

    note.cursor("b");
    note.press("Enter");
    note.press("Enter");
    note.type("c");

    expect(note.markdown()).toBe("- [ ] a\n\n  - [ ] b\n\n- [ ] c");
  });

  it("outdents on Backspace at the start of a first subtask", () => {
    const note = editor("- [ ] a\n\n  - [ ] b");

    note.cursor("b", true);
    note.press("Backspace");

    expect(note.markdown()).toBe("- [ ] a\n\n- [ ] b");
  });

  it.each([
    "- [ ] a\n\n  - bullet",
    "- bullet\n\n  - [ ] a",
    "- [x] a\n\n  - [x] b\n\n    - [ ] c\n\n- [ ] d",
    "- [ ] a\n\n  1. one",
  ])("reloads mixed nesting unchanged: %j", (markdown) => {
    const note = editor(markdown);

    expect(note.markdown()).toBe(markdown);
    expect(note.reload()).toBe(markdown);
  });

  it("reads a list of empty checkboxes as a checklist", () => {
    expect(md2json("- [ ]\n- [x]").content?.[0]?.type).toBe("taskList");
  });
});
