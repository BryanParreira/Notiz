import { Outlet, useNavigate } from "@tanstack/react-router";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useEffect, useRef } from "react";

import { events as windowsEvents } from "@notiz/plugin-windows";

import { TemplatePickerDialog } from "./template-picker";
import { useNewNote } from "./useNewNote";

import { openDailyTab } from "~/daily/open-daily-tab";
import { DevtoolsFloatingPanelHost } from "~/devtools-panel/host";
import { UndoDeleteToast } from "~/sidebar/toast/undo-delete-toast";
import * as main from "~/store/tinybase/store/main";
import { getOrCreateSessionForEventId } from "~/store/tinybase/store/sessions";
import { isTabInputSupported, useTabs } from "~/store/zustand/tabs";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";

export default function MainAppLayout() {
  useNavigationEvents();

  return <MainAppContent />;
}

function MainAppContent() {
  return (
    <>
      <Outlet />
      <UndoDeleteToast />
      <TemplatePickerDialog />
      <DevtoolsFloatingPanelHost />
    </>
  );
}

const useNavigationEvents = () => {
  const navigate = useNavigate();
  const openNew = useTabs((state) => state.openNew);
  const openNewNote = useNewNote({ behavior: "new" });
  const store = main.UI.useStore(main.STORE_ID);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    (window as any).__NOTIZ_NAVIGATE__ = (path: string) => {
      const match = path.match(/^\/app\/([^/]+)\/(.+)$/);
      if (!match) return;
      const [, type, id] = match;
      const store = storeRef.current;
      switch (type) {
        case "session":
          openNew({ type: "sessions", id });
          break;
        // People and companies have no page since Contacts was removed;
        // their pills still show a preview on hover.
        case "date":
          openDailyTab(id);
          break;
        case "task": {
          // A task opens the note it lives in, or the Tasks list.
          const source = store?.getCell("tasks", id, "source_id");
          const sourceType = String(
            store?.getCell("tasks", id, "source_type") ?? "",
          );
          if (
            typeof source === "string" &&
            sourceType.startsWith("session") &&
            store?.hasRow("sessions", source)
          ) {
            openNew({ type: "sessions", id: source });
          } else {
            openTasksTab();
          }
          break;
        }
        case "event":
          // Mentioning a meeting links to its meeting note.
          if (store?.hasRow("events", id)) {
            const title = store.getCell("events", id, "title");
            openNew({
              type: "sessions",
              id: getOrCreateSessionForEventId(
                store,
                id,
                typeof title === "string" ? title : undefined,
              ),
            });
          } else {
            openNew({ type: "calendar" });
          }
          break;
      }
    };

    let unlistenNavigate: (() => void) | undefined;
    let unlistenOpenTab: (() => void) | undefined;

    const webview = getCurrentWebviewWindow();

    void windowsEvents
      .navigate(webview)
      .listen(({ payload }) => {
        if (payload.path === "/app/new") {
          openNewNote();
        } else if (payload.path === "/app/settings") {
          const tab = (payload.search?.tab as string) ?? "app";
          openNew({ type: "settings", state: { tab } });
        } else {
          void navigate({
            to: payload.path,
            search: payload.search ?? undefined,
          });
        }
      })
      .then((fn) => {
        unlistenNavigate = fn;
      });

    void windowsEvents
      .openTab(webview)
      .listen(({ payload }) => {
        if (payload.tab.type === "sessions" && payload.tab.id === "new") {
          openNewNote();
        } else if (!isTabInputSupported(payload.tab)) {
          return;
        } else {
          openNew(payload.tab);
        }
      })
      .then((fn) => {
        unlistenOpenTab = fn;
      });

    return () => {
      delete (window as any).__NOTIZ_NAVIGATE__;
      unlistenNavigate?.();
      unlistenOpenTab?.();
    };
  }, [navigate, openNew, openNewNote]);
};
