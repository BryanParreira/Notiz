import {
  addDays,
  eachDayOfInterval,
  endOfWeek,
  format,
  startOfWeek,
  isSameDay,
  isToday,
  parse,
  parseISO,
} from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useMemo } from "react";

import { cn } from "@notiz/utils";

import {
  HomeInbox,
  HomeNotes,
  HomeSchedule,
  HomeTasks,
  INBOX_LIMIT,
  useHomeInbox,
  useHomeTasks,
} from "./home-today";
import { DAILY_DATE_FORMAT, todayKey } from "./open-daily-tab";

import { useConfigValue } from "~/shared/config";
import { StandardTabWrapper } from "~/shared/main";
import * as main from "~/store/tinybase/store/main";

function useDayEvents(day: Date) {
  const events = main.UI.useTable("events", main.STORE_ID);

  return useMemo(() => {
    const seen = new Set<string>();
    return Object.entries(events)
      .map(([id, row]) => ({
        id,
        title: String(row.title || "Untitled event"),
        start:
          typeof row.started_at === "string" ? parseISO(row.started_at) : null,
        end: typeof row.ended_at === "string" ? parseISO(row.ended_at) : null,
        allDay: Boolean(row.is_all_day),
        meetingLink:
          typeof row.meeting_link === "string" ? row.meeting_link : "",
      }))
      .filter(
        (e) =>
          e.start &&
          !Number.isNaN(e.start.getTime()) &&
          isSameDay(e.start, day),
      )
      .sort(
        (a, b) =>
          Number(b.allDay) - Number(a.allDay) ||
          a.start!.getTime() - b.start!.getTime(),
      )
      .filter((e) => {
        const key = `${e.allDay}-${e.start!.getTime()}-${e.title.trim().toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [events, day]);
}

function greeting(now: Date) {
  const hour = now.getHours();
  if (hour < 5) return "Late night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function useEventDays() {
  const events = main.UI.useTable("events", main.STORE_ID);

  return useMemo(() => {
    const days = new Set<string>();
    for (const row of Object.values(events)) {
      if (typeof row.started_at !== "string") continue;
      const start = parseISO(row.started_at);
      if (!Number.isNaN(start.getTime())) {
        days.add(format(start, DAILY_DATE_FORMAT));
      }
    }
    return days;
  }, [events]);
}

function WeekStrip({
  day,
  onSelect,
}: {
  day: Date;
  onSelect: (date: Date) => void;
}) {
  const eventDays = useEventDays();
  const days = eachDayOfInterval({
    start: startOfWeek(day, { weekStartsOn: 1 }),
    end: endOfWeek(day, { weekStartsOn: 1 }),
  });

  return (
    <div
      className="bg-muted/50 border-border/60 flex shrink-0 items-center gap-0.5 rounded-2xl border p-1"
      data-tauri-drag-region="false"
    >
      <button
        type="button"
        aria-label="Previous week"
        onClick={() => onSelect(addDays(day, -7))}
        className="text-muted-foreground hover:text-foreground rounded-full p-1.5 transition-colors"
      >
        <ChevronLeftIcon className="size-4" />
      </button>
      {days.map((d) => {
        const selected = isSameDay(d, day);
        const hasEvents = eventDays.has(format(d, DAILY_DATE_FORMAT));
        return (
          <button
            key={d.toISOString()}
            type="button"
            onClick={() => onSelect(d)}
            className={cn([
              "flex w-10 flex-col items-center gap-0.5 rounded-xl py-1.5 transition-all",
              selected
                ? "bg-background text-foreground ring-border shadow-sm ring-1"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
            ])}
          >
            <span className="text-[10px] font-medium tracking-wider uppercase">
              {format(d, "EEE")}
            </span>
            <span
              className={cn([
                "text-base leading-none tabular-nums",
                isToday(d) && !selected && "text-foreground font-semibold",
              ])}
            >
              {format(d, "d")}
            </span>
            <span
              className={cn([
                "size-1 rounded-full",
                hasEvents ? "bg-foreground/35" : "bg-transparent",
              ])}
            />
          </button>
        );
      })}
      <button
        type="button"
        aria-label="Next week"
        onClick={() => onSelect(addDays(day, 7))}
        className="text-muted-foreground hover:text-foreground rounded-full p-1.5 transition-colors"
      >
        <ChevronRightIcon className="size-4" />
      </button>
    </div>
  );
}

/** One quiet line: what's waiting in mail, tasks and the calendar. */
function TodaySummary({ now }: { now: Date }) {
  const { data } = useHomeInbox();
  const tasks = useHomeTasks(now, now);
  const events = useDayEvents(now).filter(
    (e) => e.allDay || (e.end ?? e.start!) >= now,
  );
  const unread = data?.connected
    ? data.messages.filter((m) => m.unread).length
    : 0;
  const parts = [
    unread > 0 &&
      `${unread >= INBOX_LIMIT ? `${INBOX_LIMIT}+` : unread} unread ${unread === 1 ? "email" : "emails"}`,
    tasks.length > 0 &&
      `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"} due`,
    events.length > 0
      ? `${events.length} ${events.length === 1 ? "event" : "events"} left today`
      : "no more meetings today",
  ].filter(Boolean) as string[];

  return (
    <p className="text-muted-foreground truncate text-[15px]">
      {parts.map((part, index) => (
        <span key={part}>
          {index > 0 && <span className="mx-2 opacity-40">·</span>}
          {part}
        </span>
      ))}
    </p>
  );
}

export function DayHub({
  date,
  onNavigate,
}: {
  date: string;
  onNavigate: (date: string) => void;
}) {
  const day = useMemo(() => parse(date, DAILY_DATE_FORMAT, new Date()), [date]);
  const today = isToday(day);
  const events = useDayEvents(day);
  const name = useConfigValue("user_name").trim();

  const go = (target: Date) => onNavigate(format(target, DAILY_DATE_FORMAT));
  const now = new Date();

  return (
    <StandardTabWrapper>
      <div
        data-tauri-drag-region
        className="relative flex h-full flex-col overflow-y-auto md:overflow-hidden"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(60%_100%_at_20%_0%,color-mix(in_oklab,var(--foreground)_4%,transparent),transparent)]"
        />
        <div className="relative mx-auto flex min-h-0 w-full max-w-[96rem] flex-1 flex-col gap-6 px-8 pt-8 pb-8 xl:px-10">
          <header className="flex items-end justify-between gap-6">
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-muted-foreground text-[11px] font-semibold tracking-[0.14em] uppercase">
                {today ? (
                  format(day, "EEEE, MMMM d")
                ) : (
                  <button
                    type="button"
                    data-tauri-drag-region="false"
                    onClick={() => onNavigate(todayKey())}
                    className="hover:text-foreground tracking-[0.14em] uppercase transition-colors"
                  >
                    ← Back to today
                  </button>
                )}
              </span>
              <h1 className="font-display text-foreground truncate text-[2rem] leading-[1.05] font-medium tracking-tight xl:text-[2.375rem]">
                {today
                  ? name
                    ? `${greeting(now)}, ${name.split(" ")[0]}`
                    : greeting(now)
                  : format(day, "EEEE, MMMM d")}
              </h1>
              {today && <TodaySummary now={now} />}
            </div>
            <WeekStrip day={day} onSelect={go} />
          </header>

          <div
            className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)_minmax(0,1fr)]"
            data-tauri-drag-region="false"
          >
            {today && <HomeInbox />}
            <HomeSchedule events={events} now={now} today={today} />
            <HomeTasks day={day} now={now} />
            <HomeNotes day={day} now={now} />
          </div>
        </div>
      </div>
    </StandardTabWrapper>
  );
}
