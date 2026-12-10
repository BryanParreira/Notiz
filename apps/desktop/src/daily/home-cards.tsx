import { Trans, useLingui } from "@lingui/react/macro";
import {
  AlarmClockIcon,
  CalendarDaysIcon,
  CornerDownLeftIcon,
  ListTodoIcon,
  PenLineIcon,
  StarIcon,
  SunIcon,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { cn } from "@notiz/utils";

import { captureLine, TASK_PREFIX } from "./capture";

import { useStarredIds } from "~/shared/starred";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";
import { useTabs } from "~/store/zustand/tabs";
import { useTaskItems } from "~/tasks-hub/hooks";
import { scopeCounts, type TaskScope } from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";
import { useTasksPrefs } from "~/tasks-hub/prefs";
import { parseQuickTask } from "~/tasks-hub/quick-parse";

/** A plain card, the building block of Home. */
export function HomeCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn([
        "border-border bg-card/60 rounded-2xl border p-5 empty:hidden",
        className,
      ])}
    >
      {children}
    </div>
  );
}

/**
 * One box for anything on your mind. Lines go into today's capture note;
 * lines starting with [] become tasks, with dates like "fri" read.
 */
export function QuickCapture() {
  const { t } = useLingui();
  const store = main.UI.useStore(main.STORE_ID);
  const indexes = main.UI.useIndexes(main.STORE_ID);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isTask = TASK_PREFIX.test(value);
  const parsed = useMemo(
    () => (isTask ? parseQuickTask(value.replace(TASK_PREFIX, "")) : null),
    [value, isTask],
  );

  const submit = async () => {
    const text = value.trim();
    if (!store || !text || busy) return;
    setBusy(true);
    try {
      const saved = await captureLine(store as main.Store, indexes, text);
      if (!saved) return;
      showTransientToast({
        description:
          saved === "task" ? t`Task added` : t`Saved to today's note`,
      });
      setValue("");
    } catch (error) {
      console.error("[home] capture failed", error);
      showTransientToast({
        description: t`Could not save. Try again.`,
        variant: "error",
      });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <form
      data-tauri-drag-region="false"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="border-border bg-card focus-within:border-foreground/25 flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-xs transition-colors"
    >
      {isTask ? (
        <ListTodoIcon size={17} className="text-primary shrink-0" />
      ) : (
        <PenLineIcon size={17} className="text-muted-foreground shrink-0" />
      )}
      <input
        ref={inputRef}
        value={value}
        disabled={busy}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t`Capture a thought… start with [] to make it a task`}
        aria-label={t`Quick capture`}
        className="placeholder:text-muted-foreground/70 min-w-0 flex-1 bg-transparent text-[15px] outline-hidden"
      />
      {value.trim() && (
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
          {parsed?.due && <span className="tabular-nums">{parsed.due}</span>}
          {isTask ? <Trans>New task</Trans> : <Trans>Today's note</Trans>}
          <CornerDownLeftIcon size={12} />
        </span>
      )}
    </form>
  );
}

function Stat({
  icon,
  label,
  value,
  tone,
  onClick,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  value: number;
  tone?: "alert";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-border bg-card/60 hover:bg-accent/60 flex flex-col gap-2 rounded-2xl border px-4 py-3 text-left transition-colors"
    >
      <span className="text-muted-foreground flex items-center gap-2 text-xs">
        {icon}
        {label}
      </span>
      <span
        className={cn([
          "text-2xl font-semibold tabular-nums",
          tone === "alert" && value > 0
            ? "text-red-600 dark:text-red-400"
            : "text-foreground",
        ])}
      >
        {value}
      </span>
    </button>
  );
}

/** Four numbers for the day; each opens the matching view. */
export function DayStats({ eventCount }: { eventCount: number }) {
  const items = useTaskItems();
  const now = useMemo(() => new Date(), [items]);
  const counts = useMemo(() => scopeCounts(items, now), [items, now]);
  const openScope = useTasksPrefs((state) => state.openScope);
  const openCurrent = useTabs((state) => state.openCurrent);
  const go = (scope: TaskScope) => {
    openScope(scope);
    openTasksTab();
  };
  // "Today" counts overdue too; show the two apart.
  const dueToday = counts.today - counts.overdue;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat
        icon={<SunIcon size={13} />}
        label={<Trans>Due today</Trans>}
        value={dueToday}
        onClick={() => go("today")}
      />
      <Stat
        icon={<AlarmClockIcon size={13} />}
        label={<Trans>Overdue</Trans>}
        value={counts.overdue}
        tone="alert"
        onClick={() => go("overdue")}
      />
      <Stat
        icon={<CalendarDaysIcon size={13} />}
        label={<Trans>Events today</Trans>}
        value={eventCount}
        onClick={() => openCurrent({ type: "calendar" })}
      />
      <Stat
        icon={<ListTodoIcon size={13} />}
        label={<Trans>Open tasks</Trans>}
        value={counts.all}
        onClick={() => go("all")}
      />
    </div>
  );
}

function PinnedNote({ id }: { id: string }) {
  const title = main.UI.useCell("sessions", id, "title", main.STORE_ID);
  const openCurrent = useTabs((state) => state.openCurrent);
  if (title === undefined) return null;
  return (
    <button
      type="button"
      onClick={() => openCurrent({ type: "sessions", id })}
      className="hover:bg-accent/60 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors"
    >
      <StarIcon size={13} className="shrink-0 fill-amber-400 text-amber-400" />
      <span className="text-foreground min-w-0 flex-1 truncate">
        {String(title) || "Untitled"}
      </span>
    </button>
  );
}

/** Starred notes, one click away. Hidden until something is starred. */
export function PinnedNotes() {
  const starred = useStarredIds();
  if (starred.length === 0) return null;
  return (
    <HomeCard className="flex flex-col gap-2 p-4">
      <h2 className="text-foreground px-2 text-sm font-semibold">
        <Trans>Starred</Trans>
      </h2>
      <div className="flex flex-col">
        {starred.slice(0, 8).map((id) => (
          <PinnedNote key={id} id={id} />
        ))}
      </div>
    </HomeCard>
  );
}
