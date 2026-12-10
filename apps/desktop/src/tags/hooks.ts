import { useMemo } from "react";
import { create } from "zustand";

import { countTags, sessionIdsWithTag, type TagCount } from "./actions";

import * as main from "~/store/tinybase/store/main";

export function useTagMappings() {
  return main.UI.useTable("mapping_tag_session", main.STORE_ID) as Record<
    string,
    Record<string, unknown>
  >;
}

/** Every tag with the number of notes that carry it, most used first. */
export function useAllTags(): TagCount[] {
  const mappings = useTagMappings();
  const sessions = main.UI.useRowIds("sessions", main.STORE_ID);
  return useMemo(
    () => countTags(mappings, new Set(sessions)),
    [mappings, sessions],
  );
}

export function useSessionTagNames(sessionId: string): string[] {
  const mappings = useTagMappings();
  return useMemo(() => {
    const names: string[] = [];
    for (const row of Object.values(mappings)) {
      if (row.session_id === sessionId && typeof row.tag_id === "string") {
        names.push(row.tag_id);
      }
    }
    return names.sort((a, b) => a.localeCompare(b));
  }, [mappings, sessionId]);
}

export function useSessionIdsWithTag(name: string | null): Set<string> | null {
  const mappings = useTagMappings();
  return useMemo(
    () => (name ? sessionIdsWithTag(mappings, name) : null),
    [mappings, name],
  );
}

type TagFilterStore = {
  tag: string | null;
  setTag: (tag: string | null) => void;
};

/** The tag the All notes list is filtered by, set from the sidebar. */
export const useTagFilter = create<TagFilterStore>((set) => ({
  tag: null,
  setTag: (tag) => set({ tag }),
}));
