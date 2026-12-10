import { Trans, useLingui } from "@lingui/react/macro";
import { format, isSameDay } from "date-fns";
import {
  CalendarClockIcon,
  ClockIcon,
  FileTextIcon,
  ListChecksIcon,
  SunIcon,
} from "lucide-react";
import { useMemo } from "react";

import { safeParseDate } from "@notiz/utils";

import { FolderRow, StarredNotes } from "./folders";

import * as main from "~/store/tinybase/store/main";
import { getOrCreateSessionForEventId } from "~/store/tinybase/store/sessions";
import { useTabs } from "~/store/zustand/tabs";
import { useTaskActions, useTaskItems } from "~/tasks-hub/hooks";
import { triageTasks } from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";
import { StatusBox } from "~/tasks-hub/task-row";

const MAX_RECENT = 6;
const MAX_TASKS = 5;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-muted-foreground px-3 pt-3 pb-0.5 text-xs">
      {children}
    </span>
  );
}

/**
 * Home's panel is about the day: today's page, what's next, tasks that need
 * attention, starred notes and the notes you opened last. Folders and tags
 * live in the Notes panel.
 */
export function SidebarHome() {
  const currentTab = useTabs((state) => state.currentTab);
  const openCurrent = useTabs((state) => state.openCurrent);
  const onHome =
    currentTab?.type === "empty" || currentTab?.type === "daily_summary";

  return (
    <div className="scrollbar-hide flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2 pt-3">
      <FolderRow
        icon={<SunIcon size={14} />}
        label={<Trans>Today</Trans>}
        active={onHome}
        onClick={() => openCurrent({ type: "empty" })}
      />
      <NextEvent />
      <AttentionTasks />
      <StarredNotes />
      <RecentNotes />
    </div>
  );
}

function NextEvent() {
  const store = main.UI.useStore(main.STORE_ID);
  const events = main.UI.useResultTable(
    main.QUERIES.timelineEvents,
    main.STORE_ID,
  );
  const openNew = useTabs((state) => state.openNew);
  const next = useMemo(() => {
    const now = new Date();
    let best: { id: string; title: string; start: Date } | null = null;
    for (const [id, row] of Object.entries(events)) {
      if (row.is_all_day) continue;
      const start = safeParseDate(row.started_at);
      const end = safeParseDate(row.ended_at);
      if (!start || !isSameDay(start, now)) continue;
      if ((end ?? start).getTime() < now.getTime()) continue;
      if (!best || start < best.start) {
        best = { id, title: String(row.title || ""), start };
      }
    }
    return best;
  }, [events]);

  if (!next) return null;

  return (
    <FolderRow
      icon={<CalendarClockIcon size={14} />}
      label={
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate">{next.title || <Trans>Event</Trans>}</span>
          <span className="text-muted-foreground/70 shrink-0 text-xs tabular-nums">
            {format(next.start, "h:mm a")}
          </span>
        </span>
      }
      active={false}
      onClick={() => {
        if (!store) return;
        openNew({
          type: "sessions",
          id: getOrCreateSessionForEventId(store, next.id, next.title),
        });
      }}
    />
  );
}

function AttentionTasks() {
  const { t } = useLingui();
  const items = useTaskItems();
  const { setStatus } = useTaskActions();
  const tasks = useMemo(() => triageTasks(items, new Date()), [items]);
  const openCurrent = useTabs((state) => state.openCurrent);
  const tasksTabOpen = useTabs((state) => state.currentTab?.type === "tasks");

  return (
    <div className="flex flex-col gap-0.5">
      <SectionLabel>
        <Trans>Needs attention</Trans>
      </SectionLabel>
      <FolderRow
        icon={<ListChecksIcon size={14} />}
        label={t`All tasks`}
        count={tasks.length || undefined}
        active={tasksTabOpen}
        onClick={openTasksTab}
      />
      {tasks.slice(0, MAX_TASKS).map((task) => (
        <div
          key={task.id}
          className="hover:bg-sidebar-accent/60 flex items-center gap-2 rounded-lg py-1 pr-3 pl-4 text-sm"
        >
          <StatusBox task={task} onToggle={() => setStatus(task.id, "done")} />
          <button
            type="button"
            onClick={() =>
              task.sourceType.startsWith("session") &&
              openCurrent({ type: "sessions", id: task.sourceId })
            }
            className="text-muted-foreground hover:text-foreground min-w-0 flex-1 truncate text-left"
          >
            {task.text}
          </button>
        </div>
      ))}
      {tasks.length === 0 && (
        <span className="text-muted-foreground/70 px-4 py-1 text-xs">
          <Trans>Nothing overdue or due today.</Trans>
        </span>
      )}
    </div>
  );
}

function RecentNotes() {
  const recentIds = useTabs((state) => state.recentlyOpenedSessionIds);
  const sessions = main.UI.useTable("sessions", main.STORE_ID);
  const openNew = useTabs((state) => state.openNew);
  const currentId = useTabs((state) =>
    state.currentTab?.type === "sessions" ? state.currentTab.id : null,
  );
  const recent = recentIds
    .filter((id) => sessions[id])
    .slice(0, MAX_RECENT)
    .map((id) => ({ id, title: String(sessions[id]?.title || "") }));

  return (
    <div className="flex flex-col gap-0.5">
      <SectionLabel>
        <Trans>Recent</Trans>
      </SectionLabel>
      {recent.map((note) => (
        <FolderRow
          key={note.id}
          icon={<FileTextIcon size={14} />}
          label={note.title || <Trans>Untitled</Trans>}
          active={currentId === note.id}
          onClick={() => openNew({ type: "sessions", id: note.id })}
        />
      ))}
      {recent.length === 0 && (
        <span className="text-muted-foreground/70 flex items-center gap-1.5 px-4 py-1 text-xs">
          <ClockIcon size={12} />
          <Trans>Notes you open show up here.</Trans>
        </span>
      )}
    </div>
  );
}
