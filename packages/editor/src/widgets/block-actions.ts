import { lift, setBlockType, wrapIn } from "prosemirror-commands";
import type { Node as PMNode, NodeType } from "prosemirror-model";
import { liftListItem, wrapInList } from "prosemirror-schema-list";
import { type Command, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

import { schema } from "../note/schema";
import { createTaskItemAttrs } from "../tasks";

export type InsertKind =
  | "table"
  | "divider"
  | "checklist"
  | "codeBlock"
  | "quote";
export type TextStyle = 0 | 1 | 2 | 3;
export type ListKind = "bullet" | "ordered";

function run(view: EditorView, command: Command) {
  command(view.state, (tr) => view.dispatch(tr.scrollIntoView()), view);
  view.focus();
}

function paragraph(text?: string) {
  return schema.nodes.paragraph.create(
    null,
    text ? schema.text(text) : undefined,
  );
}

function table(columns = 3, rows = 3): PMNode {
  const row = (header: boolean) =>
    schema.nodes.tableRow.create(
      null,
      Array.from({ length: columns }, () =>
        (header ? schema.nodes.tableHeader : schema.nodes.tableCell).create(
          null,
          paragraph(),
        ),
      ),
    );
  return schema.nodes.table.create(null, [
    row(true),
    ...Array.from({ length: rows - 1 }, () => row(false)),
  ]);
}

function nodesFor(kind: InsertKind): PMNode[] {
  switch (kind) {
    case "table":
      return [table(), paragraph()];
    case "divider":
      return [schema.nodes.horizontalRule.create(), paragraph()];
    case "checklist":
      return [
        schema.nodes.taskList.create(
          null,
          schema.nodes.taskItem.create(createTaskItemAttrs(false), paragraph()),
        ),
      ];
    case "codeBlock":
      return [schema.nodes.codeBlock.create()];
    case "quote":
      return [schema.nodes.blockquote.create(null, paragraph())];
  }
}

/**
 * Puts a new block where the cursor is: in place of an empty paragraph, or
 * after the top-level block the cursor is in. The title stays the title.
 */
export function insertBlock(view: EditorView, kind: InsertKind) {
  const { state } = view;
  const { $from } = state.selection;
  const nodes = nodesFor(kind);
  let tr = state.tr;
  let at: number;

  if ($from.depth === 0) {
    at = state.doc.content.size;
    tr = tr.insert(at, nodes);
  } else {
    const top = $from.node(1);
    const start = $from.before(1);
    const end = $from.after(1);
    const isTitle = start === 0;
    if (
      !isTitle &&
      top.type === schema.nodes.paragraph &&
      top.content.size === 0
    ) {
      at = start;
      tr = tr.replaceWith(start, end, nodes);
    } else {
      at = end;
      tr = tr.insert(end, nodes);
    }
  }

  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(at + 1)));
  view.dispatch(tr.scrollIntoView());
  view.focus();
}

function headingLevel(view: EditorView): number {
  const parent = view.state.selection.$from.parent;
  return parent.type === schema.nodes.heading
    ? (parent.attrs.level as number)
    : 0;
}

/** True when the cursor is in the note's title, which keeps its style. */
export function isInTitle(view: EditorView) {
  const { $from } = view.state.selection;
  return $from.depth >= 1 && $from.before(1) === 0;
}

export function currentTextStyle(view: EditorView): TextStyle {
  return Math.min(3, headingLevel(view)) as TextStyle;
}

export function setTextStyle(view: EditorView, style: TextStyle) {
  if (isInTitle(view)) return;
  run(
    view,
    style === 0
      ? setBlockType(schema.nodes.paragraph)
      : setBlockType(schema.nodes.heading, { level: style }),
  );
}

function inside(view: EditorView, type: NodeType) {
  const { $from } = view.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type === type) return true;
  }
  return false;
}

export function toggleList(view: EditorView, kind: ListKind) {
  if (isInTitle(view)) return;
  const type =
    kind === "bullet" ? schema.nodes.bulletList : schema.nodes.orderedList;
  run(
    view,
    inside(view, type) ? liftListItem(schema.nodes.listItem) : wrapInList(type),
  );
}

export function toggleQuote(view: EditorView) {
  if (isInTitle(view)) return;
  run(
    view,
    inside(view, schema.nodes.blockquote)
      ? lift
      : wrapIn(schema.nodes.blockquote),
  );
}
