import { commands as fsSyncCommands } from "@notiz/plugin-fs-sync";
import {
  type SearchDocument,
  commands as tantivy,
} from "@notiz/plugin-tantivy";

import {
  createHumanSearchableContent,
  createSessionSearchableContent,
} from "./content";
import {
  collectCells,
  collectEnhancedNotesContent,
  getSessionSearchTimestamp,
  mergeContent,
  toEpochMs,
  toTrimmedString,
} from "./utils";

import { type Store as MainStore } from "~/store/tinybase/store/main";

const SESSION_FIELDS = [
  "user_id",
  "created_at",
  "folder_id",
  "event_json",
  "title",
  "raw_md",
  "transcript",
];

const DISK_READ_CONCURRENCY = 8;

// Notes load without their text until opened, so an empty raw_md usually means
// "not loaded", not "empty". Read the note from disk so search still finds it.
async function readNoteTextFromDisk(sessionId: string): Promise<string> {
  try {
    const result = await fsSyncCommands.loadSessionContent(sessionId);
    if (result.status === "error") {
      return "";
    }
    const { rawMemoMarkdown, notes } = result.data;
    return mergeContent([
      rawMemoMarkdown ?? "",
      ...notes.map((note) => note.markdown ?? ""),
    ]);
  } catch {
    return "";
  }
}

export async function buildSessionDocument(
  store: MainStore,
  rowId: string,
): Promise<SearchDocument> {
  const row = collectCells(store, "sessions", rowId, SESSION_FIELDS);
  row.enhanced_notes_content = collectEnhancedNotesContent(store, rowId);
  const title = toTrimmedString(row.title) || "Untitled";

  let content = createSessionSearchableContent(row);
  if (!toTrimmedString(row.raw_md)) {
    content = mergeContent([content, await readNoteTextFromDisk(rowId)]);
  }

  return {
    id: rowId,
    doc_type: "session",
    language: null,
    title,
    content,
    created_at: getSessionSearchTimestamp(row),
    facets: [],
  };
}

export async function indexSessions(store: MainStore): Promise<void> {
  const rowIds = store.getRowIds("sessions");
  const documents: SearchDocument[] = [];

  for (let i = 0; i < rowIds.length; i += DISK_READ_CONCURRENCY) {
    const batch = rowIds.slice(i, i + DISK_READ_CONCURRENCY);
    documents.push(
      ...(await Promise.all(
        batch.map((rowId) => buildSessionDocument(store, rowId)),
      )),
    );
  }

  if (documents.length > 0) {
    await tantivy.updateDocuments(documents, null);
  }
}

export async function indexHumans(store: MainStore): Promise<void> {
  const fields = [
    "name",
    "email",
    "org_id",
    "job_title",
    "linkedin_username",
    "created_at",
    "memo",
  ];

  const documents: SearchDocument[] = [];

  store.forEachRow("humans", (rowId: string, _forEachCell) => {
    const row = collectCells(store, "humans", rowId, fields);
    const title = toTrimmedString(row.name) || "Unknown";

    documents.push({
      id: rowId,
      doc_type: "human",
      language: null,
      title,
      content: createHumanSearchableContent(row),
      created_at: toEpochMs(row.created_at),
      facets: [],
    });
  });

  if (documents.length > 0) {
    await tantivy.updateDocuments(documents, null);
  }
}

export async function indexOrganizations(store: MainStore): Promise<void> {
  const fields = ["name", "created_at"];

  const documents: SearchDocument[] = [];

  store.forEachRow("organizations", (rowId: string, _forEachCell) => {
    const row = collectCells(store, "organizations", rowId, fields);
    const title = toTrimmedString(row.name) || "Unknown Organization";

    documents.push({
      id: rowId,
      doc_type: "organization",
      language: null,
      title,
      content: "",
      created_at: toEpochMs(row.created_at),
      facets: [],
    });
  });

  if (documents.length > 0) {
    await tantivy.updateDocuments(documents, null);
  }
}
