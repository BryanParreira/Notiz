import { useMutation } from "@tanstack/react-query";
import { addMinutes, format, set } from "date-fns";
import { useEffect, useMemo, useRef, useState } from "react";

import { commands as calendarCommands } from "@notiz/plugin-calendar";
import type { EventStorage } from "@notiz/store";
import { Button } from "@notiz/ui/components/ui/button";

import { useSync } from "./context";

import { id } from "~/shared/utils";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";

export const DEFAULT_DURATION_MINUTES = 60;

export function withTime(day: Date, time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  // A half-typed time field reports "", which keeps the original slot.
  if (Number.isNaN(hours) || Number.isNaN(minutes) || !time) return day;
  return set(day, { hours, minutes, seconds: 0, milliseconds: 0 });
}

// Syncing reads every calendar and takes a while, so the new event is shown at
// once. The matching tracking id lets sync update this row, not add a second.
export function addCreatedEvent(
  store: main.Store,
  event: Pick<
    EventStorage,
    "tracking_id_event" | "calendar_id" | "title" | "started_at" | "ended_at"
  >,
) {
  const userId = store.getValue("user_id");
  if (!userId || !event.tracking_id_event) return;

  store.setRow("events", id(), {
    ...event,
    user_id: String(userId),
    created_at: new Date().toISOString(),
    provider: "apple",
    has_recurrence_rules: false,
    is_all_day: false,
  });
}

export function QuickAdd({
  start: initialStart,
  onClose,
}: {
  start: Date;
  onClose: () => void;
}) {
  const { scheduleSync } = useSync();
  const store = main.UI.useStore(main.STORE_ID);
  const calendars = main.UI.useTable("calendars", main.STORE_ID);
  const writable = useMemo(
    () =>
      Object.entries(calendars)
        .filter(([, row]) => row.enabled && row.tracking_id_calendar)
        .map(([id, row]) => ({
          id,
          name: String(row.name || "Calendar"),
          trackingId: String(row.tracking_id_calendar),
          provider: String(row.provider || ""),
        })),
    [calendars],
  );
  const [title, setTitle] = useState("");
  const [calendarId, setCalendarId] = useState(writable[0]?.id ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const selected = writable.find((c) => c.id === calendarId) ?? writable[0];
  const [time, setTime] = useState(() => format(initialStart, "HH:mm"));
  const start = withTime(initialStart, time);
  const end = addMinutes(start, DEFAULT_DURATION_MINUTES);

  const { mutate, isPending } = useMutation({
    mutationFn: async () => {
      if (!selected) throw new Error("No calendar connected");
      const result = await calendarCommands.createEvent(
        selected.provider as Parameters<typeof calendarCommands.createEvent>[0],
        {
          calendar_tracking_id: selected.trackingId,
          title: title.trim(),
          started_at: start.toISOString(),
          ended_at: end.toISOString(),
          is_all_day: false,
          location: null,
          notes: null,
          url: null,
        },
      );
      if (result.status === "error") throw new Error(result.error);
      if (store && selected.provider === "apple") {
        addCreatedEvent(store as main.Store, {
          tracking_id_event: result.data,
          calendar_id: selected.id,
          title: title.trim(),
          started_at: start.toISOString(),
          ended_at: end.toISOString(),
        });
      }
    },
    onSuccess: () => {
      scheduleSync();
      onClose();
    },
    onError: (error) => {
      showTransientToast({
        description:
          error instanceof Error ? error.message : "Could not create event",
        variant: "error",
      });
    },
  });

  const canSubmit = title.trim().length > 0 && !!selected && !isPending;

  return (
    <div
      className="border-border bg-popover flex w-60 flex-col gap-2 rounded-xl border p-3 shadow-lg"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <input
        ref={inputRef}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && canSubmit) mutate();
        }}
        placeholder="Add title"
        className="text-foreground placeholder:text-muted-foreground border-border w-full border-b bg-transparent pb-1 text-sm outline-none"
      />
      <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
        <span>{format(start, "EEE, MMM d")}</span>
        <input
          type="time"
          aria-label="Start time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="border-border bg-background text-foreground rounded-md border px-1.5 py-0.5"
        />
        <span>to {format(end, "h:mm a")}</span>
      </div>
      {writable.length === 0 ? (
        <div className="text-muted-foreground text-xs">
          Connect a calendar in Settings to add events.
        </div>
      ) : (
        <select
          value={selected?.id ?? ""}
          onChange={(e) => setCalendarId(e.target.value)}
          className="border-border bg-background text-foreground rounded-md border px-2 py-1 text-xs"
        >
          {writable.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button size="sm" disabled={!canSubmit} onClick={() => mutate()}>
          {isPending ? "Adding…" : "Add"}
        </Button>
      </div>
    </div>
  );
}
