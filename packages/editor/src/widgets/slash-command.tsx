import {
  autoUpdate,
  computePosition,
  flip,
  limitShift,
  offset,
  shift,
  type VirtualElement,
} from "@floating-ui/dom";
import {
  useEditorEffect,
  useEditorEventCallback,
  useEditorEventListener,
  useEditorState,
} from "@handlewithcare/react-prosemirror";
import {
  AtSignIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CodeIcon,
  CornerDownLeftIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ListIcon,
  ListOrderedIcon,
  ListTodoIcon,
  MinusIcon,
  QuoteIcon,
  Table2Icon,
  TextIcon,
} from "lucide-react";
import { setBlockType } from "prosemirror-commands";
import type { Node as PMNode } from "prosemirror-model";
import { wrapInList } from "prosemirror-schema-list";
import {
  type EditorState,
  TextSelection,
  type Transaction,
} from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@notiz/utils";

import { schema } from "../note/schema";
import { createTaskItemAttrs } from "../tasks";

// ---------------------------------------------------------------------------
// Slash command items
// ---------------------------------------------------------------------------
export type SlashCommandGroup =
  | "Text"
  | "Lists"
  | "Blocks"
  | "Insert"
  | "Templates";

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords: string[];
  group?: SlashCommandGroup;
  /** The Markdown shortcut that does the same, shown on the right. */
  hint?: string;
  /** Only listed once something is typed after the slash. */
  searchOnly?: boolean;
  action: (view: EditorView, from: number, to: number) => void;
}

function clearSlashAndRun(
  view: EditorView,
  from: number,
  to: number,
  command: (
    state: EditorState,
    dispatch?: (tr: Transaction) => void,
  ) => boolean,
) {
  const tr = view.state.tr.delete(from, to);
  view.dispatch(tr);
  command(view.state, (tr) => view.dispatch(tr));
}

/** Replaces the block the slash was typed in with new blocks. */
export function replaceSlashBlock(
  view: EditorView,
  from: number,
  to: number,
  nodes: PMNode[],
  cursorOffset = 1,
) {
  view.dispatch(view.state.tr.delete(from, to));
  const { $from } = view.state.selection;
  const blockStart = $from.before($from.depth);
  const blockEnd = $from.after($from.depth);
  const empty = $from.parent.content.size === 0;
  let tr = view.state.tr;
  // Text before the slash stays; the new blocks go after it.
  const at = empty ? blockStart : blockEnd;
  tr = empty
    ? tr.replaceWith(blockStart, blockEnd, nodes)
    : tr.insert(blockEnd, nodes);
  tr = tr.setSelection(TextSelection.near(tr.doc.resolve(at + cursorOffset)));
  view.dispatch(tr.scrollIntoView());
}

function insertInline(
  view: EditorView,
  from: number,
  to: number,
  node: PMNode,
) {
  const tr = view.state.tr.replaceWith(from, to, [node, schema.text(" ")]);
  view.dispatch(tr.scrollIntoView());
}

function dayFrom(offsetDays: number) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + offsetDays);
  return date;
}

function dateKey(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Same label the @ menu gives dates: "Thu, Dec 10".
function dateLabel(date: Date, long = false) {
  return date.toLocaleDateString("en-US", {
    weekday: long ? "long" : "short",
    month: "short",
    day: "numeric",
  });
}

function dateMention(offsetDays: number) {
  const date = dayFrom(offsetDays);
  return schema.nodes["mention-@"].create({
    id: dateKey(date),
    type: "date",
    label: dateLabel(date),
  });
}

function table(columns = 3, rows = 3): PMNode {
  const row = (header: boolean) =>
    schema.nodes.tableRow.create(
      null,
      Array.from({ length: columns }, () =>
        (header ? schema.nodes.tableHeader : schema.nodes.tableCell).create(
          null,
          schema.nodes.paragraph.create(),
        ),
      ),
    );
  return schema.nodes.table.create(null, [
    row(true),
    ...Array.from({ length: rows - 1 }, () => row(false)),
  ]);
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: "paragraph",
    group: "Text",
    label: "Text",
    description: "Plain paragraph",
    icon: TextIcon,
    keywords: ["text", "paragraph", "plain", "body"],
    action(view, from, to) {
      clearSlashAndRun(view, from, to, setBlockType(schema.nodes.paragraph));
    },
  },
  ...([1, 2, 3] as const).map(
    (level): SlashCommandItem => ({
      id: `heading${level}`,
      group: "Text",
      label: `Heading ${level}`,
      description: ["Big section title", "Section heading", "Sub-section"][
        level - 1
      ],
      icon: [Heading1Icon, Heading2Icon, Heading3Icon][level - 1],
      hint: "#".repeat(level),
      keywords: ["heading", `h${level}`, "title", "section"],
      action(view, from, to) {
        clearSlashAndRun(
          view,
          from,
          to,
          setBlockType(schema.nodes.heading, { level }),
        );
      },
    }),
  ),
  {
    id: "bulletList",
    group: "Lists",
    label: "Bullet list",
    description: "Simple list",
    icon: ListIcon,
    hint: "-",
    keywords: ["bullet", "list", "unordered", "ul"],
    action(view, from, to) {
      clearSlashAndRun(view, from, to, wrapInList(schema.nodes.bulletList));
    },
  },
  {
    id: "orderedList",
    group: "Lists",
    label: "Numbered list",
    description: "List with numbers",
    icon: ListOrderedIcon,
    hint: "1.",
    keywords: ["numbered", "list", "ordered", "ol"],
    action(view, from, to) {
      clearSlashAndRun(view, from, to, wrapInList(schema.nodes.orderedList));
    },
  },
  {
    id: "taskList",
    group: "Lists",
    label: "Checklist",
    description: "Tasks that show up in Tasks",
    icon: ListTodoIcon,
    hint: "[ ]",
    keywords: ["task", "todo", "checkbox", "check", "checklist"],
    action(view, from, to) {
      const taskItem = schema.nodes.taskItem.create(
        createTaskItemAttrs(false),
        schema.nodes.paragraph.create(),
      );
      replaceSlashBlock(
        view,
        from,
        to,
        [schema.nodes.taskList.create(null, taskItem)],
        3,
      );
    },
  },
  {
    id: "blockquote",
    group: "Blocks",
    label: "Quote",
    description: "Quoted text",
    icon: QuoteIcon,
    hint: ">",
    keywords: ["quote", "blockquote", "callout", "cite"],
    action(view, from, to) {
      clearSlashAndRun(view, from, to, (state, dispatch) => {
        const { $from, $to } = state.selection;
        const range = $from.blockRange($to);
        if (!range) return false;
        if (dispatch) {
          const tr = state.tr.wrap(range, [{ type: schema.nodes.blockquote }]);
          dispatch(tr);
        }
        return true;
      });
    },
  },
  {
    id: "codeBlock",
    group: "Blocks",
    label: "Code block",
    description: "Code with highlighting",
    icon: CodeIcon,
    hint: "```",
    keywords: ["code", "pre", "block", "snippet"],
    action(view, from, to) {
      clearSlashAndRun(view, from, to, setBlockType(schema.nodes.codeBlock));
    },
  },
  {
    id: "table",
    group: "Blocks",
    label: "Table",
    description: "3 by 3 table",
    icon: Table2Icon,
    keywords: ["table", "grid", "rows", "columns", "spreadsheet"],
    action(view, from, to) {
      replaceSlashBlock(
        view,
        from,
        to,
        [table(), schema.nodes.paragraph.create()],
        4,
      );
    },
  },
  {
    id: "horizontalRule",
    group: "Blocks",
    label: "Divider",
    description: "Line between sections",
    icon: MinusIcon,
    hint: "---",
    keywords: ["divider", "horizontal", "rule", "line", "hr", "separator"],
    action(view, from, to) {
      replaceSlashBlock(
        view,
        from,
        to,
        [schema.nodes.horizontalRule.create(), schema.nodes.paragraph.create()],
        2,
      );
    },
  },
  {
    id: "dateToday",
    group: "Insert",
    label: "Today's date",
    get description() {
      return dateLabel(dayFrom(0), true);
    },
    icon: CalendarIcon,
    keywords: ["date", "today", "now", "day"],
    action(view, from, to) {
      insertInline(view, from, to, dateMention(0));
    },
  },
  {
    id: "dateTomorrow",
    group: "Insert",
    label: "Tomorrow's date",
    description: "A date you can click",
    icon: CalendarPlusIcon,
    keywords: ["date", "tomorrow", "due"],
    action(view, from, to) {
      insertInline(view, from, to, dateMention(1));
    },
  },
  {
    id: "mention",
    group: "Insert",
    label: "Link to note",
    description: "Mention a note, task or date",
    icon: AtSignIcon,
    hint: "@",
    keywords: ["link", "mention", "note", "page", "reference", "at"],
    action(view, from, to) {
      // Hands over to the @ menu, which searches notes.
      view.dispatch(view.state.tr.insertText("@", from, to));
    },
  },
];

const GROUP_ORDER: SlashCommandGroup[] = [
  "Text",
  "Lists",
  "Blocks",
  "Insert",
  "Templates",
];

// ---------------------------------------------------------------------------
// Recent commands, kept on this device
// ---------------------------------------------------------------------------
const RECENT_KEY = "notiz-slash-recent";
const MAX_RECENT = 4;

function readRecent(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((id) => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

function rememberRecent(id: string) {
  try {
    const next = [id, ...readRecent().filter((x) => x !== id)].slice(
      0,
      MAX_RECENT,
    );
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Storage can be blocked; the menu still works.
  }
}

// ---------------------------------------------------------------------------
// Fuzzy matching
// ---------------------------------------------------------------------------
/**
 * Scores how well a query matches a word: a prefix beats a word start, which
 * beats letters in order ("hd2" finds "Heading 2"). Null when it doesn't.
 */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  if (t.startsWith(q)) return 100 - t.length;
  const wordStart = t.indexOf(` ${q}`);
  if (wordStart !== -1) return 80 - wordStart;
  const inside = t.indexOf(q);
  if (inside !== -1) return 60 - inside;
  // Letters in order only for longer queries; "me" in "1:1 meeting" is noise.
  if (q.length < 3) return null;
  let position = 0;
  let gaps = 0;
  for (const char of q) {
    const found = t.indexOf(char, position);
    if (found === -1) return null;
    gaps += found - position;
    position = found + 1;
  }
  return 40 - gaps;
}

function scoreCommand(query: string, item: SlashCommandItem): number | null {
  // What the item is called counts more than its other words.
  const label = fuzzyScore(query, item.label);
  let best: number | null = label === null ? null : label + 20;
  for (const keyword of item.keywords) {
    const score = fuzzyScore(query, keyword);
    if (score !== null && (best === null || score > best)) best = score;
  }
  return best;
}

export type SlashSection = { title: string; items: SlashCommandItem[] };

/**
 * What the menu shows. With no query: recent commands, then every group.
 * With a query: one ranked list, best match first.
 */
export function buildSections(
  query: string,
  commands: SlashCommandItem[],
  recentIds: string[] = [],
): SlashSection[] {
  if (query) {
    const ranked = commands
      .map((item) => ({ item, score: scoreCommand(query, item) }))
      .filter(
        (entry): entry is { item: SlashCommandItem; score: number } =>
          entry.score !== null,
      )
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
    return ranked.length > 0 ? [{ title: "Results", items: ranked }] : [];
  }

  const sections: SlashSection[] = [];
  const recent = recentIds
    .map((id) => commands.find((item) => item.id === id))
    .filter((item): item is SlashCommandItem => item !== undefined);
  if (recent.length > 0) sections.push({ title: "Recent", items: recent });
  for (const group of GROUP_ORDER) {
    const items = commands.filter(
      (item) => (item.group ?? "Insert") === group && !item.searchOnly,
    );
    if (items.length > 0) sections.push({ title: group, items });
  }
  return sections;
}

// ---------------------------------------------------------------------------
// Derive slash command state from EditorState (no plugin needed)
// ---------------------------------------------------------------------------
interface SlashCommandState {
  query: string;
  from: number;
  to: number;
}

function findSlashCommand(state: EditorState): SlashCommandState | null {
  const { $from } = state.selection;
  if (!state.selection.empty) return null;

  const textBefore = $from.parent.textBetween(
    0,
    $from.parentOffset,
    undefined,
    "\ufffc",
  );

  const slashIndex = textBefore.lastIndexOf("/");
  if (slashIndex === -1) return null;
  if (slashIndex > 0 && !/\s/.test(textBefore[slashIndex - 1])) return null;

  const query = textBefore.slice(slashIndex + 1);
  if (/\s/.test(query)) return null;

  const from = $from.start() + slashIndex;
  const to = $from.pos;

  return { query, from, to };
}

// ---------------------------------------------------------------------------
// React component
// ---------------------------------------------------------------------------
export function SlashCommandMenu({
  extraCommands = [],
}: {
  extraCommands?: SlashCommandItem[];
} = {}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedFrom, setDismissedFrom] = useState<number | null>(null);

  const editorState = useEditorState();
  const slashState = editorState ? findSlashCommand(editorState) : null;

  const dismissed = slashState !== null && dismissedFrom === slashState.from;
  const active = slashState !== null && !dismissed;
  const query = active ? slashState.query : "";
  const commands = useMemo(
    () => [...SLASH_COMMANDS, ...extraCommands],
    [extraCommands],
  );
  // Read once per opening, so the list doesn't reshuffle while it is open.
  const recentIds = useMemo(() => (active ? readRecent() : []), [active]);
  const sections = useMemo(
    () => (active ? buildSections(query, commands, recentIds) : []),
    [active, query, commands, recentIds],
  );
  const items = useMemo(
    () => sections.flatMap((section) => section.items),
    [sections],
  );

  if (!active && selectedIndex !== 0) {
    setSelectedIndex(0);
  }
  if (slashState === null && dismissedFrom !== null) {
    setDismissedFrom(null);
  }
  // A new query starts at the best match.
  const [lastQuery, setLastQuery] = useState(query);
  if (query !== lastQuery) {
    setLastQuery(query);
    setSelectedIndex(0);
  }

  const executeCommand = useEditorEventCallback(
    (view, item: SlashCommandItem) => {
      if (!view || !slashState) return;
      setDismissedFrom(slashState.from);
      rememberRecent(item.id);
      item.action(view, slashState.from, slashState.to);
      view.focus();
    },
  );

  useEditorEventListener("keydown", (_view, event) => {
    if (!active || items.length === 0) return false;

    if (event.key === "Escape") {
      event.preventDefault();
      if (slashState) {
        setDismissedFrom(slashState.from);
      }
      return true;
    }

    if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p")) {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + items.length - 1) % items.length);
      return true;
    }

    if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n")) {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
      return true;
    }

    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const item = items[selectedIndex];
      if (item) executeCommand(item);
      return true;
    }

    return false;
  });

  useEffect(() => {
    if (!active) return;
    selectedItemRef.current?.scrollIntoView({ block: "nearest" });
  }, [active, selectedIndex]);

  useEditorEffect((view) => {
    if (!view || !active || items.length === 0) {
      cleanupRef.current?.();
      cleanupRef.current = null;
      return;
    }

    const popup = popupRef.current;
    if (!popup) return;

    const coords = view.coordsAtPos(slashState!.from);
    const referenceEl: VirtualElement = {
      getBoundingClientRect: () =>
        new DOMRect(coords.left, coords.top, 0, coords.bottom - coords.top),
    };

    const update = () => {
      void computePosition(referenceEl, popup, {
        placement: "bottom-start",
        middleware: [offset(6), flip(), shift({ limiter: limitShift() })],
      }).then(({ x, y }) => {
        Object.assign(popup.style, {
          left: `${x}px`,
          top: `${y}px`,
        });
      });
    };

    cleanupRef.current?.();
    cleanupRef.current = autoUpdate(referenceEl, popup, update);
    update();
  });

  if (!active || items.length === 0) return null;

  let index = -1;
  return createPortal(
    <div
      ref={popupRef}
      data-editor-escape-consumer
      role="listbox"
      aria-label="Insert block"
      className={cn([
        "absolute z-[9999] flex w-[300px] flex-col",
        "border-border bg-popover/95 overflow-hidden rounded-xl border",
        "shadow-[0_2px_8px_rgba(0,0,0,0.08),0_18px_42px_-16px_rgba(0,0,0,0.34)] backdrop-blur-sm",
      ])}
      style={{ top: 0, left: 0 }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="max-h-80 overflow-y-auto p-1">
        {sections.map((section) => (
          <div key={section.title} className="pb-1">
            <div className="text-muted-foreground px-2 pt-1.5 pb-1 text-[11px] font-medium select-none">
              {section.title}
            </div>
            {section.items.map((item) => {
              index += 1;
              const itemIndex = index;
              const selected = itemIndex === selectedIndex;
              return (
                <button
                  key={`${section.title}-${item.id}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  ref={selected ? selectedItemRef : undefined}
                  className={cn([
                    "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left",
                    "cursor-pointer border-none bg-transparent transition-colors",
                    selected && "bg-accent",
                  ])}
                  onClick={() => executeCommand(item)}
                  onMouseMove={() => {
                    if (!selected) setSelectedIndex(itemIndex);
                  }}
                >
                  <span
                    className={cn([
                      "border-border bg-background flex size-8 shrink-0 items-center justify-center rounded-lg border",
                      selected && "border-foreground/20",
                    ])}
                  >
                    <item.icon className="text-foreground/80 size-4" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-foreground truncate text-[13px] font-medium">
                      {item.label}
                    </span>
                    <span className="text-muted-foreground truncate text-[11.5px]">
                      {item.description}
                    </span>
                  </span>
                  {item.hint && (
                    <kbd className="text-muted-foreground bg-muted shrink-0 rounded px-1.5 py-0.5 font-mono text-[10.5px]">
                      {item.hint}
                    </kbd>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="border-border text-muted-foreground flex items-center gap-3 border-t px-3 py-1.5 text-[11px] select-none">
        <span>↑↓ to move</span>
        <span className="flex items-center gap-1">
          <CornerDownLeftIcon className="size-3" /> to insert
        </span>
        <span>esc to close</span>
      </div>
    </div>,
    document.body,
  );
}
