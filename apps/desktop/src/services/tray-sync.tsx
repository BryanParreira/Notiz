import { useQuery } from "@tanstack/react-query";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useMemo, useRef, useState } from "react";

import { commands as openerCommands } from "@notiz/plugin-opener2";
import { commands as trayCommands } from "@notiz/plugin-tray";

import {
  buildTrayRecent,
  buildTraySummary,
  buildTrayTasks,
  collectTrayEvents,
  readIgnoredEvents,
} from "./tray-summary";

import { captureLine } from "~/daily/capture";
import { fetchInboxMessages } from "~/inbox/data";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";
import {
  createSession,
  getOrCreateSessionForEventId,
} from "~/store/tinybase/store/sessions";
import { useTabs } from "~/store/zustand/tabs";
import { rowsToItems } from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";
import { useTasksPrefs } from "~/tasks-hub/prefs";

export function TraySync() {
  const store = main.UI.useStore(main.STORE_ID);
  const events = main.UI.useTable("events", main.STORE_ID);
  const calendars = main.UI.useTable("calendars", main.STORE_ID);
  const sessions = main.UI.useTable("sessions", main.STORE_ID);
  const indexes = main.UI.useIndexes(main.STORE_ID);
  const tasks = main.UI.useTable("tasks", main.STORE_ID);
  // TraySync is mounted outside the i18n provider, so no useLingui here.
  const taskItems = useMemo(
    () =>
      rowsToItems(tasks, (sessionId) => {
        const row = sessions[sessionId];
        if (!row) return null;
        const title = typeof row.title === "string" ? row.title.trim() : "";
        return title || "Untitled";
      }),
    [tasks, sessions],
  );
  const recentIds = useTabs((state) => state.recentlyOpenedSessionIds);
  const [now, setNow] = useState(() => new Date());
  const lastSent = useRef("");

  const { data: inbox } = useQuery({
    queryKey: ["tray-inbox-unread"],
    queryFn: () => fetchInboxMessages(80),
    refetchInterval: 2 * 60 * 1000,
    retry: false,
  });
  const unread = inbox?.connected
    ? inbox.messages.filter((m) => m.unread).length
    : 0;

  // Ticks on the minute boundary so the countdown never lags the real clock.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const current = new Date();
      setNow(current);
      const untilNextMinute =
        60_000 - (current.getSeconds() * 1000 + current.getMilliseconds());
      timer = setTimeout(schedule, untilNextMinute + 250);
    };
    schedule();
    // A hidden window can pause its timers; resync the moment it wakes.
    const resync = () => {
      clearTimeout(timer);
      schedule();
    };
    window.addEventListener("focus", resync);
    document.addEventListener("visibilitychange", resync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", resync);
      document.removeEventListener("visibilitychange", resync);
    };
  }, []);

  useEffect(() => {
    const ignored = readIgnoredEvents(
      store?.getValue("ignored_events"),
      store?.getValue("ignored_recurring_series"),
    );
    const summary = buildTraySummary(
      collectTrayEvents(events, calendars, ignored, now),
      now,
      unread,
      {
        ...buildTrayTasks(taskItems, now),
        recent: buildTrayRecent(recentIds, sessions, "Untitled"),
      },
    );

    const serialized = JSON.stringify(summary);
    if (serialized === lastSent.current) return;
    lastSent.current = serialized;
    void trayCommands.setTraySummary(summary);
  }, [store, events, calendars, now, unread, taskItems, sessions, recentIds]);

  useEffect(() => {
    const unlisten = listen<{ kind: string; value: string | null }>(
      "notiz://tray-action",
      ({ payload }) => {
        const tabs = useTabs.getState();
        switch (payload.kind) {
          case "open_event": {
            if (!store || !payload.value) return;
            const sessionId = getOrCreateSessionForEventId(
              store as main.Store,
              payload.value,
            );
            tabs.openNew({ type: "sessions", id: sessionId });
            return;
          }
          case "join":
            if (payload.value) {
              void openerCommands.openUrl(payload.value, null);
            }
            return;
          case "new_note": {
            if (!store) return;
            const sessionId = createSession(store as main.Store);
            tabs.openNew({ type: "sessions", id: sessionId });
            return;
          }
          case "open_calendar":
            tabs.openNew({ type: "calendar" });
            return;
          case "open_inbox":
            tabs.openNew({ type: "inbox" });
            return;
          case "open_note":
            if (payload.value) {
              tabs.openNew({ type: "sessions", id: payload.value });
            }
            return;
          case "open_tasks":
            openTasksTab();
            return;
          case "new_task":
            openTasksTab();
            useTasksPrefs.getState().set({ composing: true, view: "list" });
            return;
          case "complete_task":
            if (store && payload.value) {
              store.setCell("tasks", payload.value, "status", "done");
            }
            return;
          case "capture": {
            if (!store || !payload.value) return;
            // The panel sends "task:" or "note:" in front of the text.
            const [mode, ...rest] = payload.value.split(":");
            const text = rest.join(":");
            void captureLine(store as main.Store, indexes, text, {
              asTask: mode === "task",
            }).catch((error) => {
              console.error("[tray] capture failed", error);
              showTransientToast({
                description: "Could not save the capture from the menu bar.",
                variant: "error",
              });
            });
            return;
          }
        }
      },
    );

    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [store, indexes]);

  return null;
}
