import { format, parse } from "date-fns";

import { md2json, parseJsonContent } from "@notiz/editor/markdown";
import { normalizeTaskContent } from "@notiz/editor/tasks";

import { DAILY_DATE_FORMAT } from "./open-daily-tab";

import { hydrateSessionContent } from "~/store/tinybase/persister/session/hydrate";
import type * as main from "~/store/tinybase/store/main";
import { createSession } from "~/store/tinybase/store/sessions";

type Node = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
  text?: string;
};

function isBlankParagraph(node: Node) {
  return (
    node.type === "paragraph" &&
    (!node.content || node.content.every((c) => !c.text?.trim() && !c.type))
  );
}

export function captureNoteTitle(date: string) {
  const day = parse(date, DAILY_DATE_FORMAT, new Date());
  return `Captured ${format(day, "MMM d, yyyy")}`;
}

// Adds markdown blocks (lines or "- [ ]" tasks) to the end of the day's capture
// note. It is an ordinary note, so what was captured shows up in the notes
// list and in search.
export async function appendToDailyNote(
  store: main.Store,
  date: string,
  markdown: string,
): Promise<string> {
  const title = captureNoteTitle(date);
  const existingId = store
    .getRowIds("sessions")
    .find((id) => store.getCell("sessions", id, "title") === title);
  const sessionId = existingId ?? createSession(store, title);

  // A note that was not opened has no text in memory; appending to that blank
  // would overwrite what is on disk.
  if (
    existingId &&
    !store.getCell("sessions", existingId, "raw_md") &&
    !(await hydrateSessionContent(store, existingId))
  ) {
    throw new Error("Could not read the capture note");
  }

  const existing = parseJsonContent(
    store.getCell("sessions", sessionId, "raw_md") as string | undefined,
  );
  const added = (md2json(markdown).content ?? []) as Node[];
  const kept = [...((existing.content ?? []) as Node[])];
  while (kept.length > 0 && isBlankParagraph(kept[kept.length - 1])) kept.pop();
  if (kept.length === 0) {
    kept.push({
      type: "heading",
      attrs: { level: 1 },
      content: [{ type: "text", text: title }],
    });
  }

  store.setCell(
    "sessions",
    sessionId,
    "raw_md",
    // Task ids are stored with the note so they never change between reads.
    JSON.stringify(
      normalizeTaskContent({
        ...existing,
        type: "doc",
        content: [...kept, ...added],
      }),
    ),
  );
  return sessionId;
}
