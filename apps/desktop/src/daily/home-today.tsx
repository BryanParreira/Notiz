import { Trans } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import {
  addDays,
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isToday,
  isTomorrow,
  parseISO,
} from "date-fns";
import {
  ArrowUpRightIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckBigIcon,
  FileTextIcon,
  InboxIcon,
  ListTodoIcon,
  MailIcon,
  NotebookPenIcon,
  VideoIcon,
} from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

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

// Panels show as many rows as fit their height, so Home fills the window
// without ever scrolling.
const ROW_PX = 42;
const MAX_ROWS = 14;

function useFitRows() {
  const ref = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(4);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      setRows(
        Math.max(1, Math.min(MAX_ROWS, Math.floor(el.clientHeight / ROW_PX))),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, rows] as const;
}
export const INBOX_LIMIT = 40;

export type HomeEvent = {
  id: string;
  title: string;
  start: Date | null;
  end: Date | null;
  allDay: boolean;
  meetingLink: string;
  color?: string | null;
};

type Tone = "blue" | "violet" | "emerald" | "amber";

const TONES: Record<Tone, string> = {
  blue: "bg-blue-500/12 text-blue-600 dark:text-blue-400",
  violet: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
  emerald: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
};

/** A soft card with an icon tile, a title, a count and a quiet link. */
function Panel({
  icon: Icon,
  tone,
  title,
  count,
  action,
  onAction,
  bodyRef,
  children,
}: {
  bodyRef?: React.Ref<HTMLDivElement>;
  icon: typeof InboxIcon;
  tone: Tone;
  title: React.ReactNode;
  count?: React.ReactNode;
  action?: React.ReactNode;
  onAction?: () => void;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn([
        "group/panel relative flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl p-2",
        "border-border/70 bg-card border",
        "shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)]",
        "dark:bg-card/70 dark:shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_12px_32px_-16px_rgba(0,0,0,0.6)]",
      ])}
    >
      <header className="flex items-center gap-2.5 px-3 pt-2.5 pb-2">
        <span
          className={cn([
            "flex size-7 shrink-0 items-center justify-center rounded-lg",
            TONES[tone],
          ])}
        >
          <Icon className="size-3.5" strokeWidth={2.25} />
        </span>
        <h2 className="text-foreground text-[13.5px] font-semibold tracking-tight">
          {title}
        </h2>
        {count}
        {action && (
          <button
            type="button"
            onClick={onAction}
            className="text-muted-foreground hover:text-foreground hover:bg-accent ml-auto flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
          >
            {action}
            <ArrowUpRightIcon className="size-3" />
          </button>
        )}
      </header>
      <div
        ref={bodyRef}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        {children}
      </div>
    </section>
  );
}

function CountPill({
  children,
  accent,
}: {
  children: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <span
      className={cn([
        "rounded-full px-2 py-px text-[11px] font-medium tabular-nums",
        accent
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground",
      ])}
    >
      {children}
    </span>
  );
}

function Empty({
  icon: Icon,
  children,
}: {
  icon: typeof InboxIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="text-muted-foreground flex min-h-[7rem] flex-1 flex-col items-center justify-center gap-2.5 text-sm">
      <span className="bg-muted/70 flex size-9 items-center justify-center rounded-full">
        <Icon className="size-4 opacity-70" />
      </span>
      {children}
    </div>
  );
}

const ROW = cn([
  "flex h-[2.625rem] w-full items-center gap-3 rounded-xl px-3 text-left text-sm",
  "transition-[background-color,opacity,transform] duration-150",
  "hover:bg-foreground/[0.045] active:scale-[0.995]",
]);

// ─── Inbox ────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  "from-blue-500 to-indigo-500",
  "from-emerald-500 to-teal-500",
  "from-violet-500 to-purple-500",
  "from-amber-500 to-orange-500",
  "from-rose-500 to-pink-500",
  "from-cyan-500 to-sky-500",
];

function initials(name: string) {
  const parts = name
    .replace(/[<>"]/g, "")
    .trim()
    .split(/[\s@._-]+/);
  const letters = (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
  return letters.toUpperCase() || "?";
}

function avatarColor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++)
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function mailTime(value: string | null) {
  if (!value) return "";
  const date = parseISO(value);
  if (Number.isNaN(date.getTime())) return "";
  return isToday(date) ? format(date, "h:mm a") : format(date, "MMM d");
}

export function useHomeInbox() {
  return useQuery({
    queryKey: ["home-inbox-glance"],
    queryFn: () => fetchInboxMessages(INBOX_LIMIT),
    staleTime: 2 * 60 * 1000,
    retry: false,
  });
}

export function HomeInbox() {
  const openCurrent = useTabs((state) => state.openCurrent);
  const { data, isLoading } = useHomeInbox();
  const [bodyRef, rows] = useFitRows();
  const messages = data?.messages ?? [];
  const unread = messages.filter((m) => m.unread).length;
  const openInbox = () => openCurrent({ type: "inbox" });

  return (
    <Panel
      bodyRef={bodyRef}
      icon={InboxIcon}
      tone="blue"
      title={<Trans>Inbox</Trans>}
      count={
        unread > 0 ? (
          <CountPill accent>
            {unread >= INBOX_LIMIT ? `${INBOX_LIMIT}+` : unread}
          </CountPill>
        ) : null
      }
      action={<Trans>Open</Trans>}
      onAction={openInbox}
    >
      {data && !data.connected && (
        <Empty icon={MailIcon}>
          <button
            type="button"
            onClick={openInbox}
            className="text-foreground hover:text-primary font-medium transition-colors"
          >
            <Trans>Connect your mail</Trans>
          </button>
        </Empty>
      )}
      {data?.connected && messages.length === 0 && (
        <Empty icon={MailIcon}>
          <Trans>You're all caught up</Trans>
        </Empty>
      )}
      {!data && !isLoading && (
        <Empty icon={MailIcon}>
          <Trans>Mail isn't available right now</Trans>
        </Empty>
      )}
      {!data && isLoading && <div className="flex-1" />}
      {messages.slice(0, rows).map((message) => {
        const sender = message.fromName || message.fromEmail;
        return (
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
                "flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[10.5px] font-semibold text-white shadow-sm",
                avatarColor(message.fromEmail || sender),
              ])}
            >
              {initials(sender)}
            </span>
            <span
              className={cn([
                "w-24 shrink-0 truncate 2xl:w-36",
                message.unread
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground",
              ])}
            >
              {sender}
            </span>
            <span
              className={cn([
                "min-w-0 flex-1 truncate",
                message.unread ? "text-foreground" : "text-muted-foreground",
              ])}
            >
              {message.subject || "(no subject)"}
            </span>
            <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
              {message.unread && (
                <span className="bg-primary size-1.5 rounded-full" />
              )}
              {mailTime(message.date)}
            </span>
          </button>
        );
      })}
    </Panel>
  );
}

// ─── Calendar ─────────────────────────────────────────────────────────────

/** Events still ahead in the next week, plus anything running right now. */
function useUpcomingEvents(now: Date): HomeEvent[] {
  const events = main.UI.useTable("events", main.STORE_ID);
  const calendars = main.UI.useTable("calendars", main.STORE_ID);
  return useMemo(() => {
    const until = addDays(now, 14);
    const seen = new Set<string>();
    return Object.entries(events)
      .map(([id, row]) => {
        const start =
          typeof row.started_at === "string" ? parseISO(row.started_at) : null;
        const end =
          typeof row.ended_at === "string" ? parseISO(row.ended_at) : null;
        const calendarId =
          typeof row.calendar_id === "string" ? row.calendar_id : "";
        return {
          id,
          title: String(row.title || "Untitled event"),
          start,
          end,
          allDay: Boolean(row.is_all_day),
          meetingLink:
            typeof row.meeting_link === "string" ? row.meeting_link : "",
          color: (calendars[calendarId]?.color as string | undefined) ?? null,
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
  }, [events, calendars, now]);
}

function dayLabel(date: Date) {
  if (isToday(date)) return "Today";
  if (isTomorrow(date)) return "Tomorrow";
  return format(date, "EEE d");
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
  const [bodyRef, rows] = useFitRows();
  const visible = (today ? upcoming : dayEvents).slice(0, rows);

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
    <Panel
      bodyRef={bodyRef}
      icon={CalendarDaysIcon}
      tone="violet"
      title={today ? <Trans>Coming up</Trans> : <Trans>Schedule</Trans>}
      action={<Trans>Calendar</Trans>}
      onAction={() => openNew({ type: "calendar" })}
    >
      {visible.length === 0 && (
        <Empty icon={CalendarDaysIcon}>
          {today ? (
            <Trans>Your week is clear</Trans>
          ) : (
            <Trans>No events this day</Trans>
          )}
        </Empty>
      )}
      {visible.map((event) => {
        const live =
          !event.allDay && event.start! <= now && (event.end ?? now) >= now;
        const past = !event.allDay && (event.end ?? event.start!) < now;
        return (
          <button
            key={event.id}
            type="button"
            onClick={() => open(event)}
            className={cn([ROW, past && "opacity-50"])}
          >
            <span className="flex w-[4.5rem] shrink-0 flex-col leading-tight">
              <span className="text-muted-foreground text-[10px] font-semibold tracking-wider uppercase">
                {dayLabel(event.start!)}
              </span>
              <span className="text-foreground/80 text-xs whitespace-nowrap tabular-nums">
                {event.allDay ? "All day" : format(event.start!, "h:mm a")}
              </span>
            </span>
            <span
              className="h-6 w-[3px] shrink-0 rounded-full"
              style={{ backgroundColor: event.color || "var(--primary)" }}
            />
            <span className="text-foreground min-w-0 flex-1 truncate font-medium">
              {event.title}
            </span>
            {live ? (
              <span className="bg-primary/15 text-primary flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold">
                <span className="bg-primary size-1.5 animate-pulse rounded-full" />
                <Trans>Now</Trans>
              </span>
            ) : event.meetingLink ? (
              <span className="bg-muted text-muted-foreground flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px]">
                <VideoIcon className="size-3" />
                <Trans>Video</Trans>
              </span>
            ) : null}
          </button>
        );
      })}
    </Panel>
  );
}

// ─── Tasks ────────────────────────────────────────────────────────────────

export function useHomeTasks(day: Date, now: Date) {
  const items = useTaskItems();
  const today = isSameDay(day, now);
  return useMemo(
    () =>
      today
        ? triageTasks(items, now)
        : items.filter((task) => {
            const due = parseDue(task.dueDate);
            return task.status !== "done" && !!due && isSameDay(due, day);
          }),
    [items, now, day, today],
  );
}

export function HomeTasks({ day, now }: { day: Date; now: Date }) {
  const tasks = useHomeTasks(day, now);
  const { setStatus } = useTaskActions();
  const [bodyRef, rows] = useFitRows();
  const openCurrent = useTabs((state) => state.openCurrent);
  // Ticked tasks show a check for a moment before they leave the list.
  const [ticking, setTicking] = useState<Set<string>>(() => new Set());

  const complete = (id: string) => {
    setTicking((prev) => new Set(prev).add(id));
    setTimeout(() => {
      setStatus(id, "done");
      setTicking((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 450);
  };

  return (
    <Panel
      bodyRef={bodyRef}
      icon={ListTodoIcon}
      tone="emerald"
      title={<Trans>Tasks</Trans>}
      count={tasks.length > 0 ? <CountPill>{tasks.length}</CountPill> : null}
      action={<Trans>All tasks</Trans>}
      onAction={openTasksTab}
    >
      {tasks.length === 0 && (
        <Empty icon={CircleCheckBigIcon}>
          <Trans>Nothing due. Enjoy the calm.</Trans>
        </Empty>
      )}
      {tasks.slice(0, rows).map((task) => {
        const overdue = dueBucket(task.dueDate, now) === "overdue";
        const done = ticking.has(task.id);
        return (
          <div
            key={task.id}
            className={cn([ROW, "group cursor-default", done && "opacity-60"])}
          >
            <button
              type="button"
              aria-label="Mark as done"
              onClick={() => complete(task.id)}
              className={cn([
                "flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-200",
                done
                  ? "scale-110 border-emerald-500 bg-emerald-500"
                  : "border-muted-foreground/40 hover:border-emerald-500 hover:bg-emerald-500/10",
              ])}
            >
              <CheckIcon
                strokeWidth={3}
                className={cn([
                  "size-2.5 transition-opacity",
                  done
                    ? "text-white opacity-100"
                    : "text-emerald-500 opacity-0 group-hover:opacity-70",
                ])}
              />
            </button>
            <button
              type="button"
              onClick={() =>
                openCurrent({ type: "sessions", id: task.sourceId })
              }
              className={cn([
                "text-foreground min-w-0 flex-1 truncate text-left transition-colors",
                done && "text-muted-foreground line-through",
              ])}
            >
              {task.text}
            </button>
            <span className="text-muted-foreground hidden max-w-[9rem] shrink-0 truncate text-xs xl:block">
              {task.sourceTitle}
            </span>
            {overdue ? (
              <span className="shrink-0 rounded-full bg-red-500/10 px-2 py-0.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                {format(parseDue(task.dueDate)!, "MMM d")}
              </span>
            ) : (
              <span className="text-muted-foreground shrink-0 text-xs">
                <Trans>Today</Trans>
              </span>
            )}
          </div>
        );
      })}
    </Panel>
  );
}

// ─── Notes ────────────────────────────────────────────────────────────────

export function HomeNotes({ day, now }: { day: Date; now: Date }) {
  const sessions = main.UI.useTable("sessions", main.STORE_ID);
  const recentIds = useTabs((state) => state.recentlyOpenedSessionIds);
  const openCurrent = useTabs((state) => state.openCurrent);
  const today = isSameDay(day, now);
  const [bodyRef, rows] = useFitRows();

  const notes = useMemo(() => {
    const list = today
      ? buildTrayRecent(recentIds, sessions, "Untitled", MAX_ROWS)
      : Object.entries(sessions)
          .filter(([, row]) => {
            if (typeof row.created_at !== "string") return false;
            const created = parseISO(row.created_at);
            return !Number.isNaN(created.getTime()) && isSameDay(created, day);
          })
          .map(([id, row]) => ({
            id,
            title: String(row.title || "").trim() || "Untitled",
          }));
    return list.slice(0, MAX_ROWS).map((note) => {
      const created = sessions[note.id]?.created_at;
      const date = typeof created === "string" ? parseISO(created) : null;
      return {
        ...note,
        when:
          date && !Number.isNaN(date.getTime())
            ? formatDistanceToNowStrict(date, { addSuffix: true })
            : "",
      };
    });
  }, [today, recentIds, sessions, day]);

  return (
    <Panel
      bodyRef={bodyRef}
      icon={NotebookPenIcon}
      tone="amber"
      title={today ? <Trans>Recent notes</Trans> : <Trans>Notes</Trans>}
    >
      {notes.length === 0 && (
        <Empty icon={FileTextIcon}>
          <Trans>No notes yet</Trans>
        </Empty>
      )}
      {notes.slice(0, rows).map((note) => (
        <button
          key={note.id}
          type="button"
          onClick={() => openCurrent({ type: "sessions", id: note.id })}
          className={ROW}
        >
          <FileTextIcon className="text-muted-foreground size-4 shrink-0" />
          <span className="text-foreground min-w-0 flex-1 truncate font-medium">
            {note.title}
          </span>
          <span className="text-muted-foreground shrink-0 text-xs">
            {note.when}
          </span>
        </button>
      ))}
    </Panel>
  );
}
