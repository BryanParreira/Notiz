import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  type VirtualElement,
} from "@floating-ui/dom";
import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorState,
} from "@handlewithcare/react-prosemirror";
import {
  BoldIcon,
  CodeIcon,
  Heading2Icon,
  Heading3Icon,
  HighlighterIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  StrikethroughIcon,
} from "lucide-react";
import { lift, setBlockType, toggleMark, wrapIn } from "prosemirror-commands";
import type { MarkType, NodeType } from "prosemirror-model";
import { liftListItem, wrapInList } from "prosemirror-schema-list";
import type { Command, EditorState } from "prosemirror-state";
import { useRef } from "react";
import { createPortal } from "react-dom";

import { cn } from "@notiz/utils";

import { schema } from "../note/schema";

function isMarkActive(state: EditorState, type: MarkType): boolean {
  const { from, $from, to, empty } = state.selection;
  if (empty) {
    return !!type.isInSet(state.storedMarks || $from.marks());
  }
  return state.doc.rangeHasMark(from, to, type);
}

const TOOLBAR_BUTTONS: {
  id: string;
  icon: React.ComponentType<{ className?: string }>;
  markType: MarkType;
}[] = [
  { id: "bold", icon: BoldIcon, markType: schema.marks.bold },
  { id: "italic", icon: ItalicIcon, markType: schema.marks.italic },
  { id: "strike", icon: StrikethroughIcon, markType: schema.marks.strike },
  { id: "code", icon: CodeIcon, markType: schema.marks.code },
  { id: "highlight", icon: HighlighterIcon, markType: schema.marks.highlight },
];

function isInside(state: EditorState, type: NodeType): boolean {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type === type) return true;
  }
  return false;
}

function headingLevel(state: EditorState): number | null {
  const parent = state.selection.$from.parent;
  return parent.type === schema.nodes.heading
    ? (parent.attrs.level as number)
    : null;
}

type BlockButton = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  active: (state: EditorState) => boolean;
  command: (state: EditorState) => Command;
};

// Turning a block on again turns it back into plain text.
function headingButton(
  level: 2 | 3,
  icon: BlockButton["icon"],
): BlockButton {
  return {
    id: `heading${level}`,
    label: `Heading ${level}`,
    icon,
    active: (state) => headingLevel(state) === level,
    command: (state) =>
      headingLevel(state) === level
        ? setBlockType(schema.nodes.paragraph)
        : setBlockType(schema.nodes.heading, { level }),
  };
}

function listButton(
  id: string,
  label: string,
  icon: BlockButton["icon"],
  type: NodeType,
): BlockButton {
  return {
    id,
    label,
    icon,
    active: (state) => isInside(state, type),
    command: (state) =>
      isInside(state, type)
        ? liftListItem(schema.nodes.listItem)
        : wrapInList(type),
  };
}

const BLOCK_BUTTONS: BlockButton[] = [
  headingButton(2, Heading2Icon),
  headingButton(3, Heading3Icon),
  listButton("bulletList", "Bullet list", ListIcon, schema.nodes.bulletList),
  listButton(
    "orderedList",
    "Numbered list",
    ListOrderedIcon,
    schema.nodes.orderedList,
  ),
  {
    id: "blockquote",
    label: "Quote",
    icon: QuoteIcon,
    active: (state) => isInside(state, schema.nodes.blockquote),
    command: (state) =>
      isInside(state, schema.nodes.blockquote)
        ? lift
        : wrapIn(schema.nodes.blockquote),
  },
];

const MARK_LABELS: Record<string, string> = {
  bold: "Bold",
  italic: "Italic",
  strike: "Strikethrough",
  code: "Inline code",
  highlight: "Highlight",
};

export function FormatToolbar() {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);

  const editorState = useEditorState();
  const hasSelection = editorState ? !editorState.selection.empty : false;

  const toggle = useEditorEventCallback((view, markType: MarkType) => {
    if (!view) return;
    toggleMark(markType)(view.state, (tr) => view.dispatch(tr));
    view.focus();
  });

  const runBlock = useEditorEventCallback((view, button: BlockButton) => {
    if (!view) return;
    button.command(view.state)(view.state, (tr) => view.dispatch(tr));
    view.focus();
  });

  useEditorEffect((view) => {
    if (!view || !hasSelection) {
      cleanupRef.current?.();
      cleanupRef.current = null;
      return;
    }

    const toolbar = toolbarRef.current;
    if (!toolbar) return;

    const { from, to } = view.state.selection;
    const start = view.coordsAtPos(from);
    const end = view.coordsAtPos(to);

    const referenceEl: VirtualElement = {
      getBoundingClientRect: () =>
        new DOMRect(
          Math.min(start.left, end.left),
          start.top,
          Math.abs(end.right - start.left),
          end.bottom - start.top,
        ),
    };

    const update = () => {
      void computePosition(referenceEl, toolbar, {
        placement: "top",
        strategy: "fixed",
        middleware: [offset(8), flip(), shift({ padding: 8 })],
      }).then(({ x, y }) => {
        Object.assign(toolbar.style, {
          left: `${x}px`,
          top: `${y}px`,
        });
      });
    };

    cleanupRef.current?.();
    cleanupRef.current = autoUpdate(referenceEl, toolbar, update);
    update();
  });

  if (!hasSelection || !editorState) return null;

  return createPortal(
    <div
      ref={toolbarRef}
      className={cn([
        "border-border bg-card/95 fixed flex items-center gap-0.5 rounded-xl border p-1",
        "shadow-[0_2px_8px_rgba(0,0,0,0.08),0_18px_42px_-16px_rgba(0,0,0,0.34)] backdrop-blur-sm",
      ])}
      style={{ top: 0, left: 0, zIndex: 40 }}
      onMouseDown={(e) => e.preventDefault()}
    >
      {TOOLBAR_BUTTONS.map((button) => {
        const active = isMarkActive(editorState, button.markType);
        return (
          <button
            key={button.id}
            type="button"
            title={MARK_LABELS[button.id]}
            aria-label={MARK_LABELS[button.id]}
            aria-pressed={active}
            className={cn([
              "flex size-8 items-center justify-center rounded-md",
              "cursor-pointer border-none transition-colors",
              active
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:bg-accent bg-transparent",
            ])}
            onClick={() => toggle(button.markType)}
          >
            <button.icon className="size-4" />
          </button>
        );
      })}
      {/* Block styles only make sense inside a single block. */}
      {editorState.selection.$from.sameParent(editorState.selection.$to) &&
        headingLevel(editorState) !== 1 && (
          <>
            <span className="bg-border mx-1 h-5 w-px" aria-hidden />
            {BLOCK_BUTTONS.map((button) => {
              const active = button.active(editorState);
              const enabled =
                active || button.command(editorState)(editorState);
              if (!enabled) return null;
              return (
                <button
                  key={button.id}
                  type="button"
                  title={button.label}
                  aria-label={button.label}
                  aria-pressed={active}
                  className={cn([
                    "flex size-8 items-center justify-center rounded-md",
                    "cursor-pointer border-none transition-colors",
                    active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent bg-transparent",
                  ])}
                  onClick={() => runBlock(button)}
                >
                  <button.icon className="size-4" />
                </button>
              );
            })}
          </>
        )}
    </div>,
    document.body,
  );
}
