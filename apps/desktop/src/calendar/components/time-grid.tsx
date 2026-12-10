import { addDays, addMinutes, format, isSameDay, startOfDay } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  AppFloatingPanel,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@notiz/ui/components/ui/popover";
import { cn, safeParseDate } from "@notiz/utils";

import { EventPopoverContent } from "./event-chip";
import { DEFAULT_DURATION_MINUTES, QuickAdd } from "./quick-add";

import { resolveCalendarColor } from "~/calendar/calendar-color";
import {
  type CalendarData,
  toTz,
  useCalendar,
  useNow,
  useTimezone,
} from "~/calendar/hooks";
import * as main from "~/store/tinybase/store/main";
import {
  dropHighlight,
  TaskChip,
  useOpenTasksByDay,
  useTaskDateDrop,
} from "~/tasks-hub/drag";
import type { TaskItem } from "~/tasks-hub/model";

const HOUR_HEIGHT = 48;
const SNAP_MINUTES = 30;
const GUTTER_WIDTH = 52;

type GridEvent = {
  id: string;
  title: string;
  start: Date;
  end: Date;
  calendarId: string | null;
  column: number;
  columns: number;
};

function minutesOfDay(date: Date) {
  return date.getHours() * 60 + date.getMinutes();
}

function layoutDay(
  events: Omit<GridEvent, "column" | "columns">[],
): GridEvent[] {
  const sorted = [...events].sort(
    (a, b) =>
      a.start.getTime() - b.start.getTime() ||
      b.end.getTime() - a.end.getTime(),
  );
  const result: GridEvent[] = [];
  let cluster: GridEvent[] = [];
  let clusterEnd = 0;
  let columnEnds: number[] = [];

  const flush = () => {
    for (const item of cluster) {
      item.columns = columnEnds.length;
    }
    result.push(...cluster);
    cluster = [];
    columnEnds = [];
  };

  for (const event of sorted) {
    if (cluster.length > 0 && event.start.getTime() >= clusterEnd) {
      flush();
    }

    let column = columnEnds.findIndex((end) => end <= event.start.getTime());
    if (column === -1) {
      column = columnEnds.length;
      columnEnds.push(0);
    }
    columnEnds[column] = event.end.getTime();
    clusterEnd = Math.max(clusterEnd, event.end.getTime());
    cluster.push({ ...event, column, columns: 1 });
  }
  flush();

  return result;
}

function EventBlock({ event }: { event: GridEvent }) {
  const calendar = useCalendar(event.calendarId);
  const now = useNow();
  const color = resolveCalendarColor(calendar?.color, event.calendarId);
  const past = event.end < now;

  const startMinutes = minutesOfDay(event.start);
  const durationMinutes = Math.max(
    20,
    (event.end.getTime() - event.start.getTime()) / 60_000,
  );
  const top = (startMinutes / 60) * HOUR_HEIGHT;
  const height = (durationMinutes / 60) * HOUR_HEIGHT - 2;
  const width = 100 / event.columns;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className={cn([
            "absolute overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left text-xs leading-tight",
            "transition-[filter,opacity] hover:brightness-95 focus-visible:outline-none dark:hover:brightness-125",
            past && "opacity-55 dark:opacity-60",
          ])}
          style={{
            top,
            height,
            left: `calc(${event.column * width}% + 1px)`,
            width: `calc(${width}% - 3px)`,
            borderColor: color,
            backgroundColor: `color-mix(in srgb, ${color} var(--event-fill), transparent)`,
            color: `color-mix(in srgb, ${color} var(--event-tint), var(--event-ink))`,
          }}
        >
          <div className="truncate font-semibold">{event.title}</div>
          {height > 34 && (
            <div className="truncate opacity-75">
              {format(event.start, "h:mm")}–{format(event.end, "h:mm a")}
            </div>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        variant="app"
        align="start"
        className="flex max-h-[80vh] w-[280px] flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <AppFloatingPanel>
          <EventPopoverContent eventId={event.id} />
        </AppFloatingPanel>
      </PopoverContent>
    </Popover>
  );
}

export function TimeGrid({
  days,
  calendarData,
}: {
  days: Date[];
  calendarData: CalendarData;
}) {
  const tz = useTimezone();
  const now = useNow();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [adding, setAdding] = useState<{ day: Date; start: Date } | null>(null);
  const eventsTable = main.UI.useResultTable(
    main.QUERIES.timelineEvents,
    main.STORE_ID,
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      const nowOffset = (minutesOfDay(now) / 60) * HOUR_HEIGHT;
      el.scrollTop =
        now.getHours() < 7
          ? 7 * HOUR_HEIGHT
          : Math.max(0, nowOffset - el.clientHeight * 0.4);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    setAdding(null);
  }, [days[0]?.getTime(), days.length]);

  const columns = useMemo(
    () =>
      days.map((day) => {
        const key = format(day, "yyyy-MM-dd");
        const ids = calendarData.eventIdsByDate[key] ?? [];
        const allDay: { id: string; title: string; count: number }[] = [];
        const timed: Omit<GridEvent, "column" | "columns">[] = [];

        for (const id of ids) {
          const row = eventsTable?.[id];
          if (!row) continue;
          const title = String(row.title ?? "");
          if (row.is_all_day) {
            const existing = allDay.find((item) => item.title === title);
            if (existing) existing.count += 1;
            else allDay.push({ id, title, count: 1 });
            continue;
          }
          const start = safeParseDate(row.started_at);
          const end = safeParseDate(row.ended_at);
          if (!start || !end) continue;
          const startTz = toTz(start, tz);
          const endTz = toTz(end, tz);
          timed.push({
            id,
            title,
            start: startTz,
            end: isSameDay(startTz, endTz)
              ? endTz
              : addMinutes(startOfDay(startTz), 24 * 60 - 1),
            calendarId: (row.calendar_id as string) || null,
          });
        }

        return { day, allDay, events: layoutDay(timed) };
      }),
    [days, calendarData, eventsTable, tz],
  );

  const tasksByDay = useOpenTasksByDay();
  const hasAllDay = columns.some((c) => c.allDay.length > 0);
  const gridTemplateColumns = `${GUTTER_WIDTH}px repeat(${days.length}, minmax(0, 1fr))`;
  const nowOffset = (minutesOfDay(now) / 60) * HOUR_HEIGHT;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onClick={() => setAdding(null)}
    >
      <div
        className="border-border grid border-b"
        style={{ gridTemplateColumns }}
      >
        <div />
        {columns.map(({ day }) => (
          <DayHeader
            key={day.toISOString()}
            day={day}
            today={isSameDay(day, now)}
            tasks={tasksByDay[format(day, "yyyy-MM-dd")] ?? []}
          />
        ))}
      </div>

      {hasAllDay && (
        <div
          className="border-border grid border-b"
          style={{ gridTemplateColumns }}
        >
          <div className="text-muted-foreground px-1 py-1 text-right text-[10px]">
            all-day
          </div>
          {columns.map(({ day, allDay }) => (
            <div
              key={day.toISOString()}
              className="border-border flex min-w-0 flex-col gap-0.5 border-l p-0.5"
            >
              {allDay.map((item) => (
                <Popover key={item.id}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="bg-primary/15 text-foreground truncate rounded px-1.5 py-0.5 text-left text-xs"
                    >
                      {item.title}
                      {item.count > 1 && (
                        <span className="text-muted-foreground ml-1">
                          ×{item.count}
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    variant="app"
                    align="start"
                    className="flex max-h-[80vh] w-[280px] flex-col"
                  >
                    <AppFloatingPanel>
                      <EventPopoverContent eventId={item.id} />
                    </AppFloatingPanel>
                  </PopoverContent>
                </Popover>
              ))}
            </div>
          ))}
        </div>
      )}

      <div
        ref={scrollRef}
        className="scrollbar-hide min-h-0 flex-1 overflow-y-auto"
      >
        <div
          className="relative grid"
          style={{ gridTemplateColumns, height: HOUR_HEIGHT * 24 }}
        >
          <div className="relative">
            {Array.from({ length: 24 }, (_, hour) => (
              <div
                key={hour}
                className="text-muted-foreground absolute right-2 -translate-y-1/2 text-[10px]"
                style={{ top: hour * HOUR_HEIGHT }}
              >
                {hour === 0 ? "" : format(new Date(2000, 0, 1, hour), "h a")}
              </div>
            ))}
          </div>

          {columns.map(({ day, events }) => (
            <div
              key={day.toISOString()}
              className={cn([
                "border-border/50 relative border-l",
                isSameDay(day, now) && "bg-primary/[0.04]",
              ])}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const minutes =
                  Math.floor(
                    ((e.clientY - rect.top) / HOUR_HEIGHT) *
                      (60 / SNAP_MINUTES),
                  ) * SNAP_MINUTES;
                e.stopPropagation();
                setAdding({
                  day,
                  start: addMinutes(startOfDay(day), minutes),
                });
              }}
            >
              {Array.from({ length: 24 }, (_, hour) => (
                <div
                  key={hour}
                  className="border-border/40 pointer-events-none absolute inset-x-0 border-t"
                  style={{ top: hour * HOUR_HEIGHT }}
                />
              ))}

              {events.map((event) => (
                <EventBlock key={event.id} event={event} />
              ))}

              {isSameDay(day, now) && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  style={{ top: nowOffset }}
                >
                  <span className="-ml-1 size-2 rounded-full bg-red-500" />
                  <span className="h-px flex-1 bg-red-500" />
                </div>
              )}

              {adding && isSameDay(adding.day, day) && (
                <>
                  <div
                    className="bg-primary/20 border-primary pointer-events-none absolute inset-x-0.5 rounded-md border-l-[3px]"
                    style={{
                      top: (minutesOfDay(adding.start) / 60) * HOUR_HEIGHT,
                      height: (DEFAULT_DURATION_MINUTES / 60) * HOUR_HEIGHT,
                    }}
                  />
                  <div
                    style={{
                      top: Math.min(
                        (minutesOfDay(adding.start) / 60) * HOUR_HEIGHT,
                        HOUR_HEIGHT * 24 - 190,
                      ),
                      // A single day fills the grid, so beside it is off screen.
                      ...(days.length === 1
                        ? { left: 8 }
                        : days.indexOf(day) >= days.length / 2
                          ? { right: "100%" }
                          : { left: "100%" }),
                    }}
                    className="absolute z-30"
                  >
                    <QuickAdd
                      key={adding.start.getTime()}
                      start={adding.start}
                      onClose={() => setAdding(null)}
                    />
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A day's heading in week view. Drop a task here to make it due that day. */
function DayHeader({
  day,
  today,
  tasks,
}: {
  day: Date;
  today: boolean;
  tasks: TaskItem[];
}) {
  const drop = useTaskDateDrop(format(day, "yyyy-MM-dd"));
  return (
    <div
      {...drop.props}
      className={cn([
        "border-border flex min-w-0 flex-col items-center gap-0.5 border-l py-1.5",
        dropHighlight(drop.over),
      ])}
    >
      <span className="text-muted-foreground text-[11px] font-medium uppercase">
        {format(day, "EEE")}
      </span>
      <span
        className={cn([
          "flex size-7 items-center justify-center rounded-full text-sm",
          today
            ? "bg-primary text-primary-foreground font-semibold"
            : "text-foreground",
        ])}
      >
        {format(day, "d")}
      </span>
      {tasks.length > 0 && (
        <div className="flex w-full min-w-0 flex-col gap-0.5 px-1 pt-1">
          {tasks.slice(0, 3).map((task) => (
            <TaskChip key={task.id} task={task} />
          ))}
          {tasks.length > 3 && (
            <span className="text-muted-foreground pl-1 text-[11px]">
              +{tasks.length - 3}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function gridDaysFor(anchor: Date, count: number, weekStartsOn: 0 | 1) {
  if (count === 7) {
    const start = startOfDay(anchor);
    const diff = (start.getDay() - weekStartsOn + 7) % 7;
    const first = addDays(start, -diff);
    return Array.from({ length: 7 }, (_, i) => addDays(first, i));
  }
  const first = startOfDay(anchor);
  return Array.from({ length: count }, (_, i) => addDays(first, i));
}
