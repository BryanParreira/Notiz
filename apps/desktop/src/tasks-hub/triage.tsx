import { Trans, useLingui } from "@lingui/react/macro";
import { AlarmClockIcon, CheckIcon, Undo2Icon } from "lucide-react";
import { useMemo, useState } from "react";

import { cn } from "@notiz/utils";

import { useTaskActions, useTaskItems } from "./hooks";
import {
  dueBucket,
  dueKey,
  type TaskItem,
  type TaskStatus,
  triageTasks,
} from "./model";
import { openTasksTab } from "./open-tasks-tab";
import { DueChip, openTaskSource, StatusBox } from "./task-row";

type Filter = "all" | "overdue" | "today";
type UndoEntry = {
  id: string;
  status: TaskStatus;
  dueDate: string | null;
  kind: "done" | "snoozed";
};

/**
 * Home's triage list: open tasks that are overdue or due today. Clear them
 * with the keyboard (E done, S snooze to tomorrow, Z undo) or the buttons.
 */
export function TriageTasks() {
  const { t } = useLingui();
  const items = useTaskItems();
  const { setStatus, setDue } = useTaskActions();
  const now = useMemo(() => new Date(), [items]);
  const [filter, setFilter] = useState<Filter>("all");
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoEntry[]>([]);

  const all = useMemo(() => triageTasks(items, now), [items, now]);
  const tasks = useMemo(
    () =>
      filter === "all"
        ? all
        : all.filter((task) => dueBucket(task.dueDate, now) === filter),
    [all, filter, now],
  );
  const overdue = all.filter(
    (task) => dueBucket(task.dueDate, now) === "overdue",
  ).length;

  if (all.length === 0 && undo.length === 0) return null;

  const focusAfter = (task: TaskItem) => {
    const index = tasks.findIndex((item) => item.id === task.id);
    const next = tasks[index + 1] ?? tasks[index - 1] ?? null;
    setFocusedId(next?.id ?? null);
  };
  const markDone = (task: TaskItem) => {
    setUndo((stack) => [
      ...stack.slice(-19),
      { id: task.id, status: task.status, dueDate: task.dueDate, kind: "done" },
    ]);
    focusAfter(task);
    setStatus(task.id, "done");
  };
  const snooze = (task: TaskItem) => {
    setUndo((stack) => [
      ...stack.slice(-19),
      {
        id: task.id,
        status: task.status,
        dueDate: task.dueDate,
        kind: "snoozed",
      },
    ]);
    focusAfter(task);
    setDue(task.id, dueKey(1));
  };
  const undoLast = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setStatus(last.id, last.status);
    setDue(last.id, last.dueDate);
    setUndo((stack) => stack.slice(0, -1));
    setFocusedId(last.id);
  };

  const focusedIndex = tasks.findIndex((task) => task.id === focusedId);
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const focused = focusedIndex === -1 ? null : tasks[focusedIndex];
    const move = (delta: number) => {
      if (tasks.length === 0) return;
      const start =
        focusedIndex === -1 ? (delta > 0 ? -1 : tasks.length) : focusedIndex;
      setFocusedId(
        tasks[Math.min(tasks.length - 1, Math.max(0, start + delta))].id,
      );
    };
    let handled = true;
    if (event.key === "j" || event.key === "ArrowDown") move(1);
    else if (event.key === "k" || event.key === "ArrowUp") move(-1);
    else if (event.key === "z") undoLast();
    else if (event.key === "e" && focused) markDone(focused);
    else if (event.key === "s" && focused) snooze(focused);
    else if (event.key === "Enter" && focused) openTaskSource(focused);
    else handled = false;
    if (handled) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const last = undo[undo.length - 1];

  return (
    <section className="flex flex-col gap-3" aria-label={t`Needs attention`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-foreground text-xl leading-none">
          <Trans>Needs attention</Trans>
        </h2>
        <div className="flex items-center gap-1 text-xs">
          {(
            [
              ["all", t`All`],
              ["overdue", t`Overdue`],
              ["today", t`Today`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={cn([
                "rounded-full px-2.5 py-1 transition-colors",
                filter === value
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              ])}
            >
              {label}
              {value === "overdue" && overdue > 0 && (
                <span className="ml-1 tabular-nums">{overdue}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {tasks.length > 0 ? (
        <ul
          tabIndex={0}
          role="listbox"
          aria-label={t`Tasks to triage`}
          onKeyDown={onKeyDown}
          className="border-border bg-card divide-border divide-y divide-dashed overflow-hidden rounded-2xl border outline-hidden focus-visible:ring-2"
        >
          {tasks.map((task) => (
            <li
              key={task.id}
              aria-selected={task.id === focusedId}
              onClick={() => setFocusedId(task.id)}
              className={cn([
                "group flex items-center gap-3 px-5 py-3",
                task.id === focusedId && "bg-accent",
              ])}
            >
              <StatusBox task={task} onToggle={() => markDone(task)} />
              <span className="text-foreground min-w-0 flex-1 truncate text-sm">
                {task.text}
              </span>
              <DueChip task={task} now={now} />
              <button
                type="button"
                aria-label={t`Snooze until tomorrow`}
                title={t`Snooze until tomorrow (S)`}
                onClick={(event) => {
                  event.stopPropagation();
                  snooze(task);
                }}
                className="text-muted-foreground hover:text-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
              >
                <AlarmClockIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <CheckIcon size={14} />
          <Trans>All clear.</Trans>
        </p>
      )}

      <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
        {last ? (
          <button
            type="button"
            onClick={undoLast}
            className="hover:text-foreground flex items-center gap-1 transition-colors"
          >
            <Undo2Icon size={12} />
            {last.kind === "done" ? (
              <Trans>Marked done. Undo (Z)</Trans>
            ) : (
              <Trans>Snoozed to tomorrow. Undo (Z)</Trans>
            )}
          </button>
        ) : (
          <span>
            <Trans>E done, S snooze, Z undo</Trans>
          </span>
        )}
        <button
          type="button"
          onClick={openTasksTab}
          className="hover:text-foreground transition-colors"
        >
          <Trans>All tasks</Trans>
        </button>
      </div>
    </section>
  );
}
