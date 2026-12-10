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
import { Fragment, Slice } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@notiz/utils";

import type { JSONContent } from "../note";
import { schema } from "../note/schema";

export interface SnippetItem {
  id: string;
  label: string;
  description?: string;
}

/**
 * Typing ";" at the start of a line or after a space opens a list of
 * snippets; Enter puts the chosen one's blocks where the cursor is.
 */
export interface SnippetConfig {
  trigger?: string;
  items: () => SnippetItem[];
  content: (id: string) => JSONContent[];
}

const MAX_ITEMS = 8;

interface SnippetState {
  query: string;
  from: number;
  to: number;
}

export function findSnippetTrigger(
  state: EditorState,
  trigger = ";",
): SnippetState | null {
  const { $from } = state.selection;
  if (!state.selection.empty) return null;
  if ($from.parent.type.spec.code) return null;

  const textBefore = $from.parent.textBetween(
    0,
    $from.parentOffset,
    undefined,
    "￼",
  );

  const index = textBefore.lastIndexOf(trigger);
  if (index === -1) return null;
  if (index > 0 && !/\s/.test(textBefore[index - 1])) return null;

  const query = textBefore.slice(index + trigger.length);
  // A space right after the trigger means plain text, like "; then".
  if (query.startsWith(" ") || query.length > 40) return null;

  return { query, from: $from.start() + index, to: $from.pos };
}

export function filterSnippets(
  items: SnippetItem[],
  query: string,
): SnippetItem[] {
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? items.filter((item) => item.label.toLowerCase().includes(needle))
    : items;
  return matches.slice(0, MAX_ITEMS);
}

export function SnippetMenu({ config }: { config: SnippetConfig }) {
  const popupRef = useRef<HTMLDivElement>(null);
  const selectedItemRef = useRef<HTMLButtonElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedFrom, setDismissedFrom] = useState<number | null>(null);

  const editorState = useEditorState();
  const snippetState = editorState
    ? findSnippetTrigger(editorState, config.trigger)
    : null;

  const dismissed =
    snippetState !== null && dismissedFrom === snippetState.from;
  const active = snippetState !== null && !dismissed;
  const items = active
    ? filterSnippets(config.items(), snippetState.query)
    : [];

  if (!active && selectedIndex !== 0) {
    setSelectedIndex(0);
  }
  if (snippetState === null && dismissedFrom !== null) {
    setDismissedFrom(null);
  }

  const insert = useEditorEventCallback((view, item: SnippetItem) => {
    if (!view || !snippetState) return;
    setDismissedFrom(snippetState.from);

    const blocks = config.content(item.id);
    const nodes = blocks.flatMap((block) => {
      try {
        return [schema.nodeFromJSON(block)];
      } catch {
        return [];
      }
    });

    let tr = view.state.tr.delete(snippetState.from, snippetState.to);
    if (nodes.length > 0) {
      tr = tr.replaceSelection(new Slice(Fragment.from(nodes), 0, 0));
    }
    view.dispatch(tr.scrollIntoView());
    view.focus();
  });

  useEditorEventListener("keydown", (_view, event) => {
    if (!active || items.length === 0) return false;

    if (event.key === "Escape") {
      event.preventDefault();
      if (snippetState) setDismissedFrom(snippetState.from);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + items.length - 1) % items.length);
      return true;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
      return true;
    }
    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      const item = items[selectedIndex];
      if (item) insert(item);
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

    const coords = view.coordsAtPos(snippetState!.from);
    const referenceEl: VirtualElement = {
      getBoundingClientRect: () =>
        new DOMRect(coords.left, coords.top, 0, coords.bottom - coords.top),
    };

    const update = () => {
      void computePosition(referenceEl, popup, {
        placement: "bottom-start",
        middleware: [offset(4), flip(), shift({ limiter: limitShift() })],
      }).then(({ x, y }) => {
        Object.assign(popup.style, { left: `${x}px`, top: `${y}px` });
      });
    };

    cleanupRef.current?.();
    cleanupRef.current = autoUpdate(referenceEl, popup, update);
    update();
  });

  if (!active || items.length === 0) return null;

  return createPortal(
    <div
      ref={popupRef}
      data-editor-escape-consumer
      data-snippet-menu
      className={cn([
        "absolute z-[9999] max-h-64 w-[260px]",
        "border-border bg-card/95 overflow-y-auto rounded-lg border p-1",
        "shadow-[0_2px_8px_rgba(0,0,0,0.08),0_18px_42px_-16px_rgba(0,0,0,0.34)] backdrop-blur-sm",
      ])}
      style={{ top: 0, left: 0 }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <div className="text-muted-foreground px-1.5 py-0.5 text-[0.65rem] font-semibold tracking-wide uppercase select-none">
        Snippets
      </div>
      {items.map((item, index) => (
        <button
          key={item.id}
          ref={index === selectedIndex ? selectedItemRef : undefined}
          className={cn([
            "flex w-full flex-col gap-px rounded-md px-2 py-1 text-left",
            "cursor-pointer border-none bg-transparent transition-colors",
            index === selectedIndex && "bg-muted",
          ])}
          onClick={() => insert(item)}
          onMouseEnter={() => setSelectedIndex(index)}
        >
          <span className="text-foreground truncate text-[0.8rem] font-medium">
            {item.label}
          </span>
          {item.description ? (
            <span className="text-muted-foreground truncate text-[0.7rem]">
              {item.description}
            </span>
          ) : null}
        </button>
      ))}
    </div>,
    document.body,
  );
}
