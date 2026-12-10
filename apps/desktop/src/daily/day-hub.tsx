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

import { HomeNotes, HomeSchedule, HomeTasks } from "./home-today";
import { DAILY_DATE_FORMAT, todayKey } from "./open-daily-tab";
import { QuickCapture } from "./quick-capture";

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
      className="flex shrink-0 items-center gap-1"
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
              "flex w-11 flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors",
              selected
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            ])}
          >
            <span className="text-[10px] font-medium tracking-wider uppercase">
              {format(d, "EEE")}
            </span>
            <span
              className={cn([
                "text-base leading-none tabular-nums",
                isToday(d) && !selected && "text-primary font-semibold",
              ])}
            >
              {format(d, "d")}
            </span>
            <span
              className={cn([
                "size-1 rounded-full",
                hasEvents
                  ? selected
                    ? "bg-background/70"
                    : "bg-primary/60"
                  : "bg-transparent",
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
        className="flex h-full flex-col overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-10 pt-10 pb-8">
          <header className="flex items-end justify-between gap-6">
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-muted-foreground text-sm">
                {today ? (
                  `${name ? `${greeting(now)}, ${name}` : greeting(now)} · ${format(day, "EEEE")}`
                ) : (
                  <button
                    type="button"
                    data-tauri-drag-region="false"
                    onClick={() => onNavigate(todayKey())}
                    className="hover:text-foreground transition-colors"
                  >
                    ← Back to today
                  </button>
                )}
              </span>
              <h1 className="font-display text-foreground truncate text-4xl leading-none font-medium tracking-tight">
                {format(day, today ? "MMMM d" : "EEEE, MMMM d")}
              </h1>
            </div>
            <WeekStrip day={day} onSelect={go} />
          </header>

          {today && <QuickCapture />}

          <div
            className="grid gap-x-10 gap-y-8 md:grid-cols-3"
            data-tauri-drag-region="false"
          >
            <HomeSchedule events={events} now={now} />
            <HomeTasks day={day} now={now} />
            <HomeNotes day={day} now={now} />
          </div>
        </div>
      </div>
    </StandardTabWrapper>
  );
}
