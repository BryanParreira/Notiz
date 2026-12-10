import { Trans } from "@lingui/react/macro";
import { format, isSameDay, parseISO } from "date-fns";
import {
  ArrowRightIcon,
  CheckIcon,
  FileTextIcon,
  VideoIcon,
} from "lucide-react";
import { useMemo } from "react";

import { cn } from "@notiz/utils";

import { buildTrayRecent } from "~/services/tray-summary";
import * as main from "~/store/tinybase/store/main";
import { getOrCreateSessionForEventId } from "~/store/tinybase/store/sessions";
import { useTabs } from "~/store/zustand/tabs";
import { useTaskActions, useTaskItems } from "~/tasks-hub/hooks";
import { dueBucket, parseDue, triageTasks } from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";

// Each column shows at most this many rows, so Home never needs to scroll.
const ROWS = 5;

export type HomeEvent = {
  id: string;
  title: string;
  start: Date | null;
  end: Date | null;
  allDay: boolean;
  meetingLink: string;
};

function Column({
  title,
  action,
  onAction,
  children,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col">
      <div className="border-border mb-2 flex items-center justify-between border-b pb-2">
        <h2 className="text-foreground text-sm font-medium">{title}</h2>
        {action && (
          <button
            type="button"
            onClick={onAction}
            className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs transition-colors"
          >
            {action}
            <ArrowRightIcon className="size-3" />
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-col">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground/80 px-2 py-2 text-sm">{children}</p>
  );
}

const ROW =
  "hover:bg-accent flex h-9 w-full items-center gap-3 rounded-lg px-2 text-left text-sm transition-colors";

export function HomeSchedule({
  events,
  now,
}: {
  events: HomeEvent[];
  now: Date;
}) {
  const store = main.UI.useStore(main.STORE_ID);
  const openCurrent = useTabs((state) => state.openCurrent);
  const openNew = useTabs((state) => state.openNew);

  // Finished meetings drop off first when the day is busy.
  const visible = useMemo(() => {
    const live = events.filter((e) => e.allDay || (e.end ?? e.start!) >= now);
    const done = events.filter((e) => !live.includes(e));
    return [...done.slice(-Math.max(0, ROWS - live.length)), ...live].slice(
      0,
      ROWS,
    );
  }, [events, now]);

  const open = (event: HomeEvent) => {
    if (!store) return;
    const sessionId = getOrCreateSessionForEventId(
      store as main.Store,
      event.id,
      event.title,
    );
    openCurrent({ type: "sessions", id: sessionId });
  };

  return (
    <Column
      title={<Trans>Schedule</Trans>}
      action={<Trans>Calendar</Trans>}
      onAction={() => openNew({ type: "calendar" })}
    >
      {visible.length === 0 && (
        <Empty>
          <Trans>No events</Trans>
        </Empty>
      )}
      {visible.map((event) => {
        const past = !event.allDay && (event.end ?? event.start!) < now;
        const live =
          !event.allDay && event.start! <= now && (event.end ?? now) >= now;
        return (
          <button
            key={event.id}
            type="button"
            onClick={() => open(event)}
            className={cn([ROW, past && "opacity-45"])}
          >
            <span className="text-muted-foreground w-[4.25rem] shrink-0 text-xs whitespace-nowrap tabular-nums">
              {event.allDay ? "All day" : format(event.start!, "h:mm a")}
            </span>
            <span className="text-foreground min-w-0 flex-1 truncate">
              {event.title}
            </span>
            {live ? (
              <span className="bg-primary text-primary-foreground shrink-0 rounded px-1.5 text-[10px] leading-4 font-medium">
                <Trans>Now</Trans>
              </span>
            ) : event.meetingLink && !past ? (
              <VideoIcon className="text-muted-foreground size-3.5 shrink-0" />
            ) : null}
          </button>
        );
      })}
    </Column>
  );
}

export function HomeTasks({ day, now }: { day: Date; now: Date }) {
  const items = useTaskItems();
  const { setStatus } = useTaskActions();
  const openCurrent = useTabs((state) => state.openCurrent);
  const today = isSameDay(day, now);

  const tasks = useMemo(
    () =>
      today
        ? triageTasks(items, now)
        : items.filter((task) => {
            const due = parseDue(task.dueDate);
            return task.status !== "done" && !!due && isSameDay(due, day);
          }),
    [items, now, day, today],
  );

  return (
    <Column
      title={
        <span className="flex items-center gap-2">
          <Trans>Tasks</Trans>
          {tasks.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal tabular-nums">
              {tasks.length}
            </span>
          )}
        </span>
      }
      action={<Trans>All tasks</Trans>}
      onAction={openTasksTab}
    >
      {tasks.length === 0 && (
        <Empty>
          <Trans>Nothing due. Nice.</Trans>
        </Empty>
      )}
      {tasks.slice(0, ROWS).map((task) => {
        const overdue = dueBucket(task.dueDate, now) === "overdue";
        return (
          <div key={task.id} className={cn([ROW, "group cursor-default"])}>
            <button
              type="button"
              aria-label="Mark as done"
              onClick={() => setStatus(task.id, "done")}
              className="border-muted-foreground/50 hover:border-primary hover:bg-primary/10 flex size-4 shrink-0 items-center justify-center rounded-full border transition-colors"
            >
              <CheckIcon className="text-primary size-2.5 opacity-0 group-hover:opacity-60" />
            </button>
            <button
              type="button"
              onClick={() =>
                openCurrent({ type: "sessions", id: task.sourceId })
              }
              className="text-foreground min-w-0 flex-1 truncate text-left"
            >
              {task.text}
            </button>
            {overdue && (
              <span className="shrink-0 text-xs text-red-500">
                {format(parseDue(task.dueDate)!, "MMM d")}
              </span>
            )}
          </div>
        );
      })}
      {tasks.length > ROWS && (
        <button
          type="button"
          onClick={openTasksTab}
          className="text-muted-foreground hover:text-foreground px-2 pt-1 text-left text-xs"
        >
          <Trans>{tasks.length - ROWS} more</Trans>
        </button>
      )}
    </Column>
  );
}

export function HomeNotes({ day, now }: { day: Date; now: Date }) {
  const sessions = main.UI.useTable("sessions", main.STORE_ID);
  const recentIds = useTabs((state) => state.recentlyOpenedSessionIds);
  const openCurrent = useTabs((state) => state.openCurrent);
  const today = isSameDay(day, now);

  const notes = useMemo(() => {
    if (today) return buildTrayRecent(recentIds, sessions, "Untitled");
    return Object.entries(sessions)
      .filter(([, row]) => {
        if (typeof row.created_at !== "string") return false;
        const created = parseISO(row.created_at);
        return !Number.isNaN(created.getTime()) && isSameDay(created, day);
      })
      .map(([id, row]) => ({
        id,
        title: String(row.title || "").trim() || "Untitled",
      }))
      .slice(0, ROWS);
  }, [today, recentIds, sessions, day]);

  return (
    <Column title={today ? <Trans>Recent notes</Trans> : <Trans>Notes</Trans>}>
      {notes.length === 0 && (
        <Empty>
          <Trans>No notes yet</Trans>
        </Empty>
      )}
      {notes.map((note) => (
        <button
          key={note.id}
          type="button"
          onClick={() => openCurrent({ type: "sessions", id: note.id })}
          className={ROW}
        >
          <FileTextIcon className="text-muted-foreground size-3.5 shrink-0" />
          <span className="text-foreground min-w-0 flex-1 truncate">
            {note.title}
          </span>
        </button>
      ))}
    </Column>
  );
}
