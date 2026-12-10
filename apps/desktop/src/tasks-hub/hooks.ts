import { useLingui } from "@lingui/react/macro";
import { useCallback, useMemo } from "react";

import {
  rowsToItems,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from "./model";

import * as main from "~/store/tinybase/store/main";

/** Every task in the vault, with the title of the note it lives in. */
export function useTaskItems(): TaskItem[] {
  const { t } = useLingui();
  const untitled = t`Untitled`;
  const tasks = main.UI.useTable("tasks", main.STORE_ID);
  const sessions = main.UI.useTable("sessions", main.STORE_ID);

  return useMemo(
    () =>
      rowsToItems(tasks, (sessionId) => {
        const row = sessions[sessionId];
        if (!row) return null;
        const title = typeof row.title === "string" ? row.title.trim() : "";
        return title || untitled;
      }),
    [tasks, sessions, untitled],
  );
}

export function useTaskActions() {
  const store = main.UI.useStore(main.STORE_ID);

  const setStatus = useCallback(
    (taskId: string, status: TaskStatus) => {
      store?.setCell("tasks", taskId, "status", status);
    },
    [store],
  );
  const setPriority = useCallback(
    (taskId: string, priority: TaskPriority) => {
      if (!store) return;
      if (priority) store.setCell("tasks", taskId, "priority", priority);
      else store.delCell("tasks", taskId, "priority");
    },
    [store],
  );
  const setDue = useCallback(
    (taskId: string, due: string | null) => {
      store?.setCell("tasks", taskId, "due_date", due ?? "");
    },
    [store],
  );

  return { setStatus, setPriority, setDue };
}

/** The same changes for several tasks at once, in one undo step. */
export function useBulkTaskActions() {
  const store = main.UI.useStore(main.STORE_ID);

  const apply = useCallback(
    (ids: Iterable<string>, change: (id: string) => void) => {
      if (!store) return;
      store.transaction(() => {
        for (const id of ids) {
          if (store.hasRow("tasks", id)) change(id);
        }
      });
    },
    [store],
  );

  return useMemo(
    () => ({
      setStatus: (ids: Iterable<string>, status: TaskStatus) =>
        apply(ids, (id) => store?.setCell("tasks", id, "status", status)),
      setDue: (ids: Iterable<string>, due: string | null) =>
        apply(ids, (id) => store?.setCell("tasks", id, "due_date", due ?? "")),
      setPriority: (ids: Iterable<string>, priority: TaskPriority) =>
        apply(ids, (id) =>
          priority
            ? store?.setCell("tasks", id, "priority", priority)
            : store?.delCell("tasks", id, "priority"),
        ),
    }),
    [apply, store],
  );
}
