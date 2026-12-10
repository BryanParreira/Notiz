import type { EditorView } from "prosemirror-view";
import {
  forwardRef,
  type UIEventHandler,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import type { JSONContent, NoteEditorRef } from "@notiz/editor/note";

import { Backlinks } from "./backlinks";
import { useMetaUnderTitle } from "./doc-layout";
import { DocToolbar } from "./doc-toolbar";
import { NoteMetaRow } from "./meta-row";
import { NoteOutline } from "./outline";
import { RawEditor } from "./raw";
import { SearchBar } from "./search/bar";
import { useSearch } from "./search/context";
import { TemplateStrip } from "./template-strip";

import { useCaretNearBottom } from "~/session/components/caret-position-context";
import { useScrollPreservation } from "~/shared/hooks/useScrollPreservation";
import { onTemplateInsert, templateContent } from "~/shared/note-templates";
import type { Tab } from "~/store/zustand/tabs";

export interface NoteInputHandle {
  focus: () => void;
  focusAtStart: () => void;
  focusAtPixelWidth: (pixelWidth: number) => void;
  insertAtStartAndFocus: (content: string) => void;
  prepareForTabChange: () => void;
}

export const NoteInput = forwardRef<
  NoteInputHandle,
  {
    tab: Extract<Tab, { type: "sessions" }>;
    onNavigateToTitle?: (pixelWidth?: number) => void;
    onScroll?: UIEventHandler<HTMLDivElement>;
  }
>(({ tab, onNavigateToTitle, onScroll }, ref) => {
  const editorRef = useRef<NoteEditorRef>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [view, setView] = useState<EditorView | null>(null);
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  const [meta, setMeta] = useState<HTMLDivElement | null>(null);
  const sessionId = tab.id;
  const metaTop = useMetaUnderTitle(view, column, meta);

  const { scrollRef, onBeforeTabChange } = useScrollPreservation("raw");

  useImperativeHandle(
    ref,
    () => ({
      focus: () => editorRef.current?.commands.focus(),
      focusAtStart: () => editorRef.current?.commands.focusAtStart(),
      focusAtPixelWidth: (px) =>
        editorRef.current?.commands.focusAtPixelWidth(px),
      insertAtStartAndFocus: (content) =>
        editorRef.current?.commands.insertAtStartAndFocus(content),
      prepareForTabChange: onBeforeTabChange,
    }),
    [onBeforeTabChange],
  );

  const handleViewReady = useCallback((editorView: EditorView) => {
    setView(editorView);
  }, []);

  const handleViewDisposed = useCallback((editorView: EditorView) => {
    setView((current) => (current === editorView ? null : current));
  }, []);

  useCaretNearBottom({ view, container, enabled: true });

  useEffect(
    () =>
      onTemplateInsert(({ sessionId: target, template }) => {
        if (target !== sessionId) return;
        const editor = editorRef.current;
        const current = editor?.view?.state.doc.toJSON() as
          | JSONContent
          | undefined;
        if (!editor || !current) return;

        const blocks = [...(current.content ?? [])];
        while (blocks.length > 1 && isEmptyBlock(blocks[blocks.length - 1])) {
          blocks.pop();
        }
        const [first] = blocks;
        const titled =
          first?.type === "heading" && !blockText(first).trim()
            ? [
                {
                  type: "heading",
                  attrs: { level: 1 },
                  content: [{ type: "text", text: template.title }],
                },
                ...blocks.slice(1),
              ]
            : blocks;

        editor.commands.replaceContent({
          type: "doc",
          content: [...titled, ...templateContent(template)],
        });
        editor.commands.focus();
      }),
    [sessionId],
  );

  const search = useSearch();
  const showSearchBar = search?.isVisible ?? false;

  useEffect(() => {
    search?.close();
  }, [sessionId]);

  return (
    <div className="-mx-2 flex h-full flex-col">
      {showSearchBar && (
        <div className="px-3 pt-1">
          <SearchBar editorRef={editorRef} readOnly={false} />
        </div>
      )}

      <div className="relative flex-1 overflow-hidden">
        <NoteOutline view={view} scroller={container} />
        <DocToolbar view={view} />
        <div
          ref={(node) => {
            scrollRef.current = node;
            setContainer(node);
          }}
          onClick={() => editorRef.current?.commands.focus()}
          onScroll={onScroll}
          className="scroll-fade-y h-full overflow-auto px-6 pt-16 pb-32 md:px-16"
        >
          <div
            ref={setColumn}
            className="relative mx-auto w-full max-w-[46rem]"
          >
            <NoteMetaRow
              ref={setMeta}
              sessionId={sessionId}
              className="absolute inset-x-0 z-[1]"
              // Hidden until it knows where the title ends, so it never
              // flashes over the text.
              style={
                metaTop === null
                  ? { visibility: "hidden", top: 0 }
                  : { top: metaTop }
              }
            />
            <RawEditor
              ref={editorRef}
              sessionId={sessionId}
              onNavigateToTitle={onNavigateToTitle}
              onViewReady={handleViewReady}
              onViewDisposed={handleViewDisposed}
            />
            <TemplateStrip sessionId={sessionId} />
            <Backlinks sessionId={sessionId} />
          </div>
        </div>
      </div>
    </div>
  );
});

export function blockText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.text) return node.text;
  return (node.content ?? []).map(blockText).join("");
}

function isEmptyBlock(node: JSONContent): boolean {
  return node.type === "paragraph" && !blockText(node).trim();
}
