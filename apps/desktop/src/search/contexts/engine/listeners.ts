import { RowListener } from "tinybase/with-schemas";

import { commands as tantivy } from "@notiz/plugin-tantivy";

import { createHumanSearchableContent } from "./content";
import { buildSessionDocument } from "./indexing";
import {
  collectCells,
  toEpochMs,
  toTrimmedString,
} from "./utils";

import { Schemas } from "~/store/tinybase/store/main";
import { type Store as MainStore } from "~/store/tinybase/store/main";

const SESSION_INDEX_DEBOUNCE_MS = 2000;

// The editor writes to the store about every 500ms while typing; re-indexing
// the whole note each time is wasted work, so wait for a pause per note.
export function createSessionListener(): RowListener<
  Schemas,
  "sessions",
  null,
  MainStore
> {
  const pending = new Map<string, ReturnType<typeof setTimeout>>();

  return (store, _, rowId) => {
    const existing = pending.get(rowId);
    if (existing) {
      clearTimeout(existing);
    }

    pending.set(
      rowId,
      setTimeout(() => {
        pending.delete(rowId);
        void updateSessionInIndex(store, rowId);
      }, SESSION_INDEX_DEBOUNCE_MS),
    );
  };
}

async function updateSessionInIndex(store: MainStore, rowId: string) {
  try {
    if (!store.hasRow("sessions", rowId)) {
      await tantivy.removeDocument(rowId, null);
      return;
    }

    await tantivy.updateDocument(
      await buildSessionDocument(store, rowId),
      null,
    );
  } catch (error) {
    console.error("Failed to update session in search index:", error);
  }
}

export function createHumanListener(): RowListener<
  Schemas,
  "humans",
  null,
  MainStore
> {
  return (store, _, rowId) => {
    try {
      const rowExists = store.getRow("humans", rowId);

      if (!rowExists) {
        void tantivy.removeDocument(rowId, null);
      } else {
        const fields = ["name", "email", "created_at"];
        const row = collectCells(store, "humans", rowId, fields);
        const title = toTrimmedString(row.name) || "Unknown";

        void tantivy.updateDocument(
          {
            id: rowId,
            doc_type: "human",
            language: null,
            title,
            content: createHumanSearchableContent(row),
            created_at: toEpochMs(row.created_at),
            facets: [],
          },
          null,
        );
      }
    } catch (error) {
      console.error("Failed to update human in search index:", error);
    }
  };
}

export function createOrganizationListener(): RowListener<
  Schemas,
  "organizations",
  null,
  MainStore
> {
  return (store, _, rowId) => {
    try {
      const rowExists = store.getRow("organizations", rowId);

      if (!rowExists) {
        void tantivy.removeDocument(rowId, null);
      } else {
        const fields = ["name", "created_at"];
        const row = collectCells(store, "organizations", rowId, fields);
        const title = toTrimmedString(row.name) || "Unknown Organization";

        void tantivy.updateDocument(
          {
            id: rowId,
            doc_type: "organization",
            language: null,
            title,
            content: "",
            created_at: toEpochMs(row.created_at),
            facets: [],
          },
          null,
        );
      }
    } catch (error) {
      console.error("Failed to update organization in search index:", error);
    }
  };
}
