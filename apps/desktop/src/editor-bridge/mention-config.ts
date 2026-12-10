import { useMemo } from "react";

import type { MentionConfig } from "@notiz/editor/widgets";

import { parseMentionDate } from "./mention-dates";

import { useSearchEngine } from "~/search/contexts/engine";
import * as main from "~/store/tinybase/store/main";

export function useMentionConfig(): MentionConfig {
  const sessions = main.UI.useResultTable(
    main.QUERIES.timelineSessions,
    main.STORE_ID,
  );
  const { search } = useSearchEngine();
  const tasks = main.UI.useTable("tasks", main.STORE_ID);
  const events = main.UI.useResultTable(
    main.QUERIES.timelineEvents,
    main.STORE_ID,
  );

  return useMemo(
    () => ({
      trigger: "@",
      handleSearch: async (query: string) => {
        const results: {
          id: string;
          type: string;
          label: string;
          content?: string;
        }[] = [];

        if (query.trim()) {
          const needle = query.trim().toLowerCase();
          const date = parseMentionDate(query);
          if (date) {
            results.push({ id: date.key, type: "date", label: date.label });
          }
          const searchResults = await search(query);
          // Only notes: Contacts was removed, so people aren't offered.
          const noteHits = searchResults.filter(
            (hit) => hit.document.type === "session",
          );
          for (const hit of noteHits.slice(0, 4)) {
            results.push({
              id: hit.document.id,
              type: hit.document.type,
              label: hit.document.title,
            });
          }
          // Open tasks and calendar events whose text matches.
          let taskCount = 0;
          for (const [rowId, row] of Object.entries(tasks)) {
            if (taskCount >= 2) break;
            const text = String(row.text_preview ?? "").trim();
            if (row.status === "done" || !text) continue;
            if (!text.toLowerCase().includes(needle)) continue;
            results.push({ id: rowId, type: "task", label: text });
            taskCount += 1;
          }
          const now = Date.now();
          const matchingEvents = Object.entries(events)
            .filter(([, row]) =>
              String(row.title ?? "")
                .toLowerCase()
                .includes(needle),
            )
            .map(([rowId, row]) => ({
              rowId,
              title: String(row.title ?? ""),
              distance: Math.abs(
                Date.parse(String(row.started_at ?? "")) - now,
              ),
            }))
            .sort((a, b) => (a.distance || 0) - (b.distance || 0))
            .slice(0, 2);
          for (const event of matchingEvents) {
            results.push({
              id: event.rowId,
              type: "event",
              label: event.title,
            });
          }
          return results.slice(0, 8);
        } else {
          Object.entries(sessions).forEach(([rowId, row]) => {
            const title = row.title as string | undefined;
            if (title) {
              results.push({ id: rowId, type: "session", label: title });
            }
          });
        }

        return results.slice(0, 5);
      },
    }),
    [sessions, search, tasks, events],
  );
}
