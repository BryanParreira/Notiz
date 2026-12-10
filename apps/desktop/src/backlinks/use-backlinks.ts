import { useEffect, useState } from "react";

import { commands as fsSyncCommands } from "@notiz/plugin-fs-sync";

import {
  collectMentionIdsFromDoc,
  collectMentionIdsFromText,
} from "./mentions";

import * as main from "~/store/tinybase/store/main";

const REFRESH_MS = 2000;
const DISK_READ_CONCURRENCY = 8;
const MAX_RESULTS = 50;

export type Backlink = { id: string; title: string; createdAt: string };

// Parsed mentions per note, keyed by the exact text they came from, so a note
// is parsed again only after its text changes.
const textCache = new Map<string, { raw: string; ids: Set<string> }>();
// Notes load without their text until opened, so for those we read the file
// once per app run. Cleared for a note as soon as its text is in memory.
const diskCache = new Map<string, Set<string>>();
const diskPending = new Map<string, Promise<void>>();

function idsFromStoreText(sessionId: string, raw: string): Set<string> {
  const cached = textCache.get(sessionId);
  if (cached && cached.raw === raw) {
    return cached.ids;
  }
  const ids = collectMentionIdsFromText(raw);
  textCache.set(sessionId, { raw, ids });
  return ids;
}

async function readMentionsFromDisk(sessionId: string): Promise<void> {
  try {
    const result = await fsSyncCommands.loadSessionContent(sessionId);
    if (result.status === "error") {
      diskCache.set(sessionId, new Set());
      return;
    }
    const { rawMemoTiptapJson, rawMemoMarkdown, notes } = result.data;
    const ids = rawMemoTiptapJson
      ? collectMentionIdsFromDoc(rawMemoTiptapJson)
      : collectMentionIdsFromText(rawMemoMarkdown ?? "");
    for (const note of notes) {
      for (const id of collectMentionIdsFromText(note.markdown ?? "")) {
        ids.add(id);
      }
    }
    diskCache.set(sessionId, ids);
  } catch {
    diskCache.set(sessionId, new Set());
  }
}

async function loadMissingFromDisk(sessionIds: string[]): Promise<boolean> {
  const missing = sessionIds.filter(
    (id) => !diskCache.has(id) && !diskPending.has(id),
  );
  if (missing.length === 0) {
    return false;
  }

  let index = 0;
  const worker = async () => {
    while (index < missing.length) {
      const id = missing[index++];
      const pending = readMentionsFromDisk(id);
      diskPending.set(id, pending);
      await pending;
      diskPending.delete(id);
    }
  };
  await Promise.all(
    Array.from({ length: DISK_READ_CONCURRENCY }, () => worker()),
  );
  return true;
}

function scan(
  store: main.Store,
  targetId: string,
): { links: Backlink[]; unloaded: string[] } {
  const links: Backlink[] = [];
  const unloaded: string[] = [];

  for (const id of store.getRowIds("sessions")) {
    if (id === targetId) continue;
    const raw = store.getCell("sessions", id, "raw_md");
    let ids: Set<string> | undefined;
    if (typeof raw === "string" && raw.trim()) {
      diskCache.delete(id);
      ids = idsFromStoreText(id, raw);
    } else {
      ids = diskCache.get(id);
      if (!ids) {
        unloaded.push(id);
        continue;
      }
    }
    if (ids.has(targetId)) {
      const title = store.getCell("sessions", id, "title");
      const createdAt = store.getCell("sessions", id, "created_at");
      links.push({
        id,
        title: typeof title === "string" ? title : "",
        createdAt: typeof createdAt === "string" ? createdAt : "",
      });
    }
  }

  links.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { links: links.slice(0, MAX_RESULTS), unloaded };
}

/**
 * Notes whose text @mentions the given note, person or company, newest first.
 * Rescans at most every 2 seconds while notes change.
 */
export function useBacklinks(targetId: string | null | undefined): Backlink[] {
  const store = main.UI.useStore(main.STORE_ID) as main.Store | undefined;
  const [links, setLinks] = useState<Backlink[]>([]);

  useEffect(() => {
    if (!store || !targetId) {
      setLinks([]);
      return;
    }

    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const run = () => {
      timer = null;
      if (disposed) return;
      const result = scan(store, targetId);
      setLinks(result.links);
      if (result.unloaded.length > 0) {
        void loadMissingFromDisk(result.unloaded).then((loaded) => {
          if (loaded && !disposed) {
            setLinks(scan(store, targetId).links);
          }
        });
      }
    };

    run();
    const listenerId = store.addTableListener("sessions", () => {
      if (!timer) timer = setTimeout(run, REFRESH_MS);
    });

    return () => {
      disposed = true;
      store.delListener(listenerId);
      if (timer) clearTimeout(timer);
    };
  }, [store, targetId]);

  return links;
}
