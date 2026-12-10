import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { addDays, format, isSameDay, isToday, parseISO } from "date-fns";
import {
  ArrowRightIcon,
  CheckIcon,
  FileTextIcon,
  MailIcon,
  VideoIcon,
} from "lucide-react";
import { useMemo } from "react";

import { cn } from "@notiz/utils";

import { fetchInboxMessages } from "~/inbox/data";
import { selectInboxMessageOnOpen } from "~/inbox/pending-selection";
import { buildTrayRecent } from "~/services/tray-summary";
import * as main from "~/store/tinybase/store/main";
import { getOrCreateSessionForEventId } from "~/store/tinybase/store/sessions";
import { useTabs } from "~/store/zustand/tabs";
import { useTaskActions, useTaskItems } from "~/tasks-hub/hooks";
import { dueBucket, parseDue, triageTasks } from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";

// Each column shows at most this many rows, so Home never needs to scroll.
const ROWS = 4;
const INBOX_LIMIT = 40;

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

/** Events still ahead in the next week, plus anything running right now. */
function useUpcomingEvents(now: Date): HomeEvent[] {
  const events = main.UI.useTable("events", main.STORE_ID);
  return useMemo(() => {
    const until = addDays(now, 7);
    const seen = new Set<string>();
    return Object.entries(events)
      .map(([id, row]) => {
        const start =
          typeof row.started_at === "string" ? parseISO(row.started_at) : null;
        const end =
          typeof row.ended_at === "string" ? parseISO(row.ended_at) : null;
        return {
          id,
          title: String(row.title || "Untitled event"),
          start,
          end,
          allDay: Boolean(row.is_all_day),
          meetingLink:
            typeof row.meeting_link === "string" ? row.meeting_link : "",
        };
      })
      .filter((e) => {
        if (!e.start || Number.isNaN(e.start.getTime())) return false;
        if (e.start > until) return false;
        if (e.allDay) return isSameDay(e.start, now) || e.start > now;
        return (e.end ?? e.start) >= now;
      })
      .sort((a, b) => a.start!.getTime() - b.start!.getTime())
      .filter((e) => {
        const key = `${e.start!.getTime()}-${e.title.trim().toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [events, now]);
}

function whenLabel(event: HomeEvent) {
  const start = event.start!;
  const day = isToday(start) ? "" : `${format(start, "EEE")} `;
  return event.allDay
    ? `${day}All day`.trim()
    : `${day}${format(start, "h:mm a")}`;
}

export function HomeSchedule({
  events: dayEvents,
  now,
  today,
}: {
  events: HomeEvent[];
  now: Date;
  today: boolean;
}) {
  const store = main.UI.useStore(main.STORE_ID);
  const openCurrent = useTabs((state) => state.openCurrent);
  const openNew = useTabs((state) => state.openNew);
  const upcoming = useUpcomingEvents(now);
  const events = today ? upcoming : dayEvents;
  const visible = events.slice(0, ROWS);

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
      title={today ? <Trans>Coming up</Trans> : <Trans>Calendar</Trans>}
      action={<Trans>Calendar</Trans>}
      onAction={() => openNew({ type: "calendar" })}
    >
      {visible.length === 0 && (
        <Empty>
          {today ? (
            <Trans>Nothing on your calendar this week</Trans>
          ) : (
            <Trans>No events</Trans>
          )}
        </Empty>
      )}
      {visible.map((event) => {
        const live =
          !event.allDay && event.start! <= now && (event.end ?? now) >= now;
        return (
          <button
            key={event.id}
            type="button"
            onClick={() => open(event)}
            className={ROW}
          >
            <span className="text-muted-foreground w-[5.5rem] shrink-0 text-xs whitespace-nowrap tabular-nums">
              {today
                ? whenLabel(event)
                : event.allDay
                  ? "All day"
                  : format(event.start!, "h:mm a")}
            </span>
            <span className="text-foreground min-w-0 flex-1 truncate">
              {event.title}
            </span>
            {live ? (
              <span className="bg-primary text-primary-foreground shrink-0 rounded px-1.5 text-[10px] leading-4 font-medium">
                <Trans>Now</Trans>
              </span>
            ) : event.meetingLink ? (
              <VideoIcon className="text-muted-foreground size-3.5 shrink-0" />
            ) : null}
          </button>
        );
      })}
    </Column>
  );
}

function mailTime(value: string | null) {
  if (!value) return "";
  const date = parseISO(value);
  if (Number.isNaN(date.getTime())) return "";
  return isToday(date) ? format(date, "h:mm a") : format(date, "MMM d");
}

export function HomeInbox() {
  const openCurrent = useTabs((state) => state.openCurrent);
  const { data, isLoading } = useQuery({
    queryKey: ["home-inbox-glance"],
    queryFn: () => fetchInboxMessages(INBOX_LIMIT),
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
  const messages = data?.messages ?? [];
  const unread = messages.filter((m) => m.unread).length;
  const openInbox = () => openCurrent({ type: "inbox" });

  return (
    <Column
      title={
        <span className="flex items-center gap-2">
          <Trans>Inbox</Trans>
          {unread > 0 && (
            <span className="text-muted-foreground text-xs font-normal tabular-nums">
              <Trans>
                {unread >= INBOX_LIMIT ? `${INBOX_LIMIT}+` : unread} unread
              </Trans>
            </span>
          )}
        </span>
      }
      action={<Trans>Open inbox</Trans>}
      onAction={openInbox}
    >
      {data && !data.connected && (
        <button type="button" onClick={openInbox} className={ROW}>
          <MailIcon className="text-muted-foreground size-3.5 shrink-0" />
          <span className="text-muted-foreground">
            <Trans>Connect your mail to see it here</Trans>
          </span>
        </button>
      )}
      {data?.connected && messages.length === 0 && (
        <Empty>
          <Trans>No new mail</Trans>
        </Empty>
      )}
      {!data && !isLoading && (
        <Empty>
          <Trans>Mail isn't available right now</Trans>
        </Empty>
      )}
      {messages.slice(0, ROWS).map((message) => (
        <button
          key={message.id}
          type="button"
          onClick={() => {
            selectInboxMessageOnOpen(message.id);
            openInbox();
          }}
          className={ROW}
        >
          <span
            className={cn([
              "size-1.5 shrink-0 rounded-full",
              message.unread ? "bg-primary" : "bg-transparent",
            ])}
          />
          <span
            className={cn([
              "w-24 shrink-0 truncate lg:w-32",
              message.unread
                ? "text-foreground font-medium"
                : "text-muted-foreground",
            ])}
          >
            {message.fromName || message.fromEmail}
          </span>
          <span className="text-foreground min-w-0 flex-1 truncate">
            {message.subject || "(no subject)"}
          </span>
          <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
            {mailTime(message.date)}
          </span>
        </button>
      ))}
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
    if (today) {
      return buildTrayRecent(recentIds, sessions, "Untitled").slice(0, ROWS);
    }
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
