import type { Store as TinyStore } from "tinybase/with-schemas";

import type { Schemas } from "@notiz/store";

type Store = TinyStore<Schemas>;

export const MAX_TAG_LENGTH = 40;

/**
 * Tags live in each note's _meta.json as a list of names. In the store a tag's
 * row id is its name, and the note link's row id is "<noteId>:<name>", which is
 * the same shape the loader uses, so saved and loaded rows line up.
 */
export function normalizeTagName(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, "")
    .replace(/\s+/g, "-")
    .replace(/[,:]/g, "")
    .slice(0, MAX_TAG_LENGTH)
    .toLowerCase();
}

export function tagMappingId(sessionId: string, name: string): string {
  return `${sessionId}:${name}`;
}

export function listSessionTags(store: Store, sessionId: string): string[] {
  const names: string[] = [];
  for (const rowId of store.getRowIds("mapping_tag_session")) {
    const row = store.getRow("mapping_tag_session", rowId);
    if (row.session_id === sessionId && typeof row.tag_id === "string") {
      const name = store.getCell("tags", row.tag_id, "name");
      names.push(typeof name === "string" && name ? name : row.tag_id);
    }
  }
  return names.sort((a, b) => a.localeCompare(b));
}

export function addTagToSession(
  store: Store,
  sessionId: string,
  rawName: string,
): string | null {
  const name = normalizeTagName(rawName);
  if (!name) {
    return null;
  }

  const userId = String(
    store.getCell("sessions", sessionId, "user_id") ??
      store.getValue("user_id") ??
      "",
  );

  store.transaction(() => {
    if (!store.hasRow("tags", name)) {
      store.setRow("tags", name, { user_id: userId, name });
    }
    store.setRow("mapping_tag_session", tagMappingId(sessionId, name), {
      user_id: userId,
      tag_id: name,
      session_id: sessionId,
    });
  });

  return name;
}

export function removeTagFromSession(
  store: Store,
  sessionId: string,
  name: string,
) {
  store.transaction(() => {
    store.delRow("mapping_tag_session", tagMappingId(sessionId, name));

    const stillUsed = store
      .getRowIds("mapping_tag_session")
      .some(
        (rowId) =>
          store.getCell("mapping_tag_session", rowId, "tag_id") === name,
      );
    if (!stillUsed) {
      store.delRow("tags", name);
    }
  });
}

export type TagCount = { name: string; count: number };

export function countTags(
  mappings: Record<string, Record<string, unknown>>,
  sessionIds?: Set<string>,
): TagCount[] {
  const counts = new Map<string, number>();
  for (const row of Object.values(mappings)) {
    const tag = row.tag_id;
    const session = row.session_id;
    if (typeof tag !== "string" || !tag || typeof session !== "string") {
      continue;
    }
    if (sessionIds && !sessionIds.has(session)) {
      continue;
    }
    counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function sessionIdsWithTag(
  mappings: Record<string, Record<string, unknown>>,
  name: string,
): Set<string> {
  const ids = new Set<string>();
  for (const row of Object.values(mappings)) {
    if (row.tag_id === name && typeof row.session_id === "string") {
      ids.add(row.session_id);
    }
  }
  return ids;
}
