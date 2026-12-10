import { Trans, useLingui } from "@lingui/react/macro";
import {
  CalendarClockIcon,
  ListChecksIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@notiz/ui/components/ui/select";
import { cn } from "@notiz/utils";

import { TASK_DRAG_TYPE } from "./drag-data";
import { useBulkTaskActions, useTaskActions, useTaskItems } from "./hooks";
import { PRIORITY_DOT, useTaskLabels } from "./labels";
import {
  dueKey,
  filterTasks,
  type GroupBy,
  groupTasks,
  overdueIds,
  PRIORITIES,
  rangeIds,
  scopeCounts,
  scopeTasks,
  SCOPES,
  STATUSES,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from "./model";
import { useTasksPrefs } from "./prefs";
import { addQuickTask } from "./quick-add";
import { parseQuickTask } from "./quick-parse";
import {
  DueChip,
  openTaskSource,
  StatusBox,
  TaskMenu,
  TaskRow,
} from "./task-row";

import { StandardTabWrapper } from "~/shared/main";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";

export { openTasksTab } from "./open-tasks-tab";

export function TabContentTasks() {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const items = useTaskItems();
  const { view, groupBy, scope, set } = useTasksPrefs();
  const [query, setQuery] = useState("");
  const now = useMemo(() => new Date(), [items]);

  const counts = useMemo(() => scopeCounts(items, now), [items, now]);
  const visible = useMemo(
    () =>
      filterTasks(
        scopeTasks(items, scope, now, { keepDone: view === "board" }),
        { query },
      ),
    [items, scope, now, view, query],
  );

  return (
    <StandardTabWrapper>
      <div className="flex h-full flex-col">
        <header
          data-tauri-drag-region
          className="border-border flex flex-col gap-3 border-b px-6 pt-6 pb-3"
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex min-w-0 flex-1 items-baseline gap-3">
              <h1 className="font-display text-foreground text-3xl leading-none">
                <Trans>Tasks</Trans>
              </h1>
              <span className="text-muted-foreground text-sm">
                <Trans>{counts.all} open</Trans>
              </span>
            </div>
            <label className="border-input bg-card flex h-8 items-center gap-2 rounded-md border px-2">
              <SearchIcon size={14} className="text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t`Filter tasks`}
                aria-label={t`Filter tasks`}
                className="w-40 bg-transparent text-sm outline-hidden"
              />
            </label>
            <div
              role="radiogroup"
              aria-label={t`Layout`}
              className="border-input flex h-8 overflow-hidden rounded-md border text-sm"
            >
              {(["list", "board"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={view === option}
                  onClick={() => set({ view: option })}
                  className={cn([
                    "px-3 transition-colors",
                    view === option
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  ])}
                >
                  {option === "list" ? (
                    <Trans>List</Trans>
                  ) : (
                    <Trans>Board</Trans>
                  )}
                </button>
              ))}
            </div>
            {view === "list" && (
              <Select
                value={groupBy}
                onValueChange={(value) => set({ groupBy: value as GroupBy })}
              >
                <SelectTrigger
                  aria-label={t`Group by`}
                  className="bg-card h-8 w-36 shadow-none focus:ring-0"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["due", "note", "priority", "status"] as const).map(
                    (option) => (
                      <SelectItem key={option} value={option}>
                        {labels.groupBy[option]}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            )}
          </div>
          <nav
            role="tablist"
            aria-label={t`Views`}
            className="-mb-3 flex gap-1 overflow-x-auto"
          >
            {SCOPES.map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={scope === option}
                onClick={() => set({ scope: option })}
                className={cn([
                  "flex items-center gap-1.5 border-b-2 px-2.5 pb-2 text-sm transition-colors",
                  scope === option
                    ? "border-primary text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                ])}
              >
                {labels.scope[option]}
                <span
                  className={cn([
                    "text-xs tabular-nums opacity-70",
                    option === "overdue" &&
                      counts.overdue > 0 &&
                      "text-red-600 opacity-100 dark:text-red-400",
                  ])}
                >
                  {counts[option]}
                </span>
              </button>
            ))}
          </nav>
        </header>

        <QuickAdd />

        {items.length === 0 ? (
          <EmptyTasks />
        ) : view === "board" ? (
          <TasksBoard tasks={visible} now={now} />
        ) : (
          <TasksList
            tasks={visible}
            groupBy={groupBy}
            now={now}
            overdueCount={counts.overdue}
            allItems={items}
          />
        )}
      </div>
    </StandardTabWrapper>
  );
}

function QuickAdd() {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const store = main.UI.useStore(main.STORE_ID);
  const indexes = main.UI.useIndexes(main.STORE_ID);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => parseQuickTask(value), [value]);

  const submit = async () => {
    if (!store || !indexes || !parsed.text || busy) return;
    setBusy(true);
    try {
      await addQuickTask(store as main.Store, indexes, parsed);
      setValue("");
    } catch (error) {
      console.error("[tasks] quick add failed", error);
      showTransientToast({
        description: t`Could not add the task. Try again.`,
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-border border-b px-6 py-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="mx-auto flex max-w-4xl items-center gap-3"
      >
        <PlusIcon size={14} className="text-muted-foreground shrink-0" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setValue("");
          }}
          disabled={busy}
          placeholder={t`Add a task, like "Send invoice fri !high"`}
          aria-label={t`Add a task`}
          className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-hidden"
        />
        {value.trim() && (
          <span className="text-muted-foreground flex shrink-0 items-center gap-2 text-xs">
            {parsed.priority && (
              <span className="flex items-center gap-1">
                <span
                  className={cn([
                    "inline-block size-2 rounded-full",
                    PRIORITY_DOT[parsed.priority],
                  ])}
                />
                {labels.priority[parsed.priority]}
              </span>
            )}
            {parsed.due && (
              <span className="flex items-center gap-1 tabular-nums">
                <CalendarClockIcon size={12} />
                {parsed.due}
              </span>
            )}
            <span className="opacity-70">
              <Trans>Enter adds to today's capture note</Trans>
            </span>
          </span>
        )}
      </form>
    </div>
  );
}

function EmptyTasks() {
  return (
    <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-sm">
      <ListChecksIcon size={28} className="opacity-60" />
      <p className="text-foreground font-medium">
        <Trans>No tasks yet</Trans>
      </p>
      <p className="max-w-sm">
        <Trans>
          Add one above, or type [ ] at the start of a line in any note. Every
          task shows up here.
        </Trans>
      </p>
    </div>
  );
}

const PRIORITY_KEYS: Record<string, (typeof PRIORITIES)[number] | ""> = {
  "1": "urgent",
  "2": "high",
  "3": "medium",
  "4": "low",
  "0": "",
};

function TasksList({
  tasks,
  groupBy,
  now,
  overdueCount,
  allItems,
}: {
  tasks: TaskItem[];
  groupBy: GroupBy;
  now: Date;
  overdueCount: number;
  allItems: TaskItem[];
}) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setPriority } = useTaskActions();
  const bulk = useBulkTaskActions();
  const groups = useMemo(
    () => groupTasks(tasks, groupBy, now),
    [tasks, groupBy, now],
  );
  const flat = useMemo(() => groups.flatMap((group) => group.tasks), [groups]);
  const order = useMemo(() => flat.map((task) => task.id), [flat]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const anchorRef = useRef<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());

  const focusedIndex = flat.findIndex((task) => task.id === focusedId);

  // Drop ids that left the view (filtered out or deleted).
  useEffect(() => {
    setSelected((current) => {
      const kept = [...current].filter((id) => order.includes(id));
      return kept.length === current.size ? current : new Set(kept);
    });
  }, [order]);

  useEffect(() => {
    if (focusedId) {
      rowRefs.current.get(focusedId)?.scrollIntoView({ block: "nearest" });
    }
  }, [focusedId]);

  const onRowClick = (id: string, event: React.MouseEvent) => {
    setFocusedId(id);
    if (event.shiftKey && anchorRef.current) {
      const range = rangeIds(order, anchorRef.current, id);
      setSelected((current) => new Set([...current, ...range]));
      return;
    }
    anchorRef.current = id;
    if (event.metaKey || event.ctrlKey) {
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    } else {
      setSelected(new Set());
    }
  };

  const groupLabel = (key: string, sample: TaskItem) => {
    switch (groupBy) {
      case "due":
        return labels.due[key as keyof typeof labels.due];
      case "priority":
        return labels.priority[key as keyof typeof labels.priority];
      case "status":
        return labels.status[key as TaskStatus];
      case "note":
        return sample.sourceTitle || t`Other`;
    }
  };

  const moveOverdueToToday = () => {
    bulk.setDue(overdueIds(allItems, now), dueKey(0, now));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement) return;
    if ((event.metaKey || event.ctrlKey) && event.key === "a") {
      setSelected(new Set(order));
      event.preventDefault();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const move = (delta: number) => {
      if (flat.length === 0) return;
      const start =
        focusedIndex === -1 ? (delta > 0 ? -1 : flat.length) : focusedIndex;
      const next = Math.min(flat.length - 1, Math.max(0, start + delta));
      if (event.shiftKey && focusedId) {
        setSelected(
          (current) => new Set([...current, focusedId, flat[next].id]),
        );
      }
      setFocusedId(flat[next].id);
      event.preventDefault();
    };
    const focused = focusedIndex === -1 ? null : flat[focusedIndex];

    if (event.key === "j" || event.key === "J" || event.key === "ArrowDown") {
      return move(1);
    }
    if (event.key === "k" || event.key === "K" || event.key === "ArrowUp") {
      return move(-1);
    }
    if (event.key === "Escape" && selected.size > 0) {
      setSelected(new Set());
      event.preventDefault();
      return;
    }
    const targets =
      selected.size > 0 ? [...selected] : focused ? [focused.id] : [];
    if (targets.length === 0) return;
    if (event.key === "x") {
      const allDone = targets.every(
        (id) => flat.find((task) => task.id === id)?.status === "done",
      );
      bulk.setStatus(targets, allDone ? "todo" : "done");
      event.preventDefault();
    } else if (event.key === "t") {
      bulk.setDue(targets, dueKey(0, now));
      event.preventDefault();
    } else if (event.key === "m") {
      bulk.setDue(targets, dueKey(1, now));
      event.preventDefault();
    } else if (event.key === "Enter" && focused) {
      openTaskSource(focused);
      event.preventDefault();
    } else if (event.key in PRIORITY_KEYS) {
      if (targets.length === 1)
        setPriority(targets[0], PRIORITY_KEYS[event.key]);
      else bulk.setPriority(targets, PRIORITY_KEYS[event.key]);
      event.preventDefault();
    }
  };

  if (tasks.length === 0) {
    return (
      <p className="text-muted-foreground p-8 text-center text-sm">
        <Trans>Nothing here.</Trans>
      </p>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={t`Task list`}
        aria-multiselectable
        className="scroll-fade-y flex-1 overflow-y-auto px-6 py-4 outline-hidden"
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-16">
          {groups.map((group) => (
            <section key={group.key || "none"} className="flex flex-col gap-2">
              <h2 className="text-muted-foreground flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
                {groupLabel(group.key, group.tasks[0])}
                <span className="tabular-nums opacity-70">
                  {group.tasks.length}
                </span>
                {groupBy === "due" &&
                  group.key === "overdue" &&
                  overdueCount > 0 && (
                    <button
                      type="button"
                      onClick={moveOverdueToToday}
                      className="text-primary hover:bg-accent ml-auto rounded-md px-2 py-0.5 text-xs font-normal tracking-normal normal-case"
                    >
                      <Trans>Move all to today</Trans>
                    </button>
                  )}
              </h2>
              <ul
                role="listbox"
                aria-label={groupLabel(group.key, group.tasks[0])}
                className="border-border bg-card divide-border divide-y overflow-hidden rounded-xl border"
              >
                {group.tasks.map((task) => (
                  <TaskRow
                    key={task.id}
                    ref={(node) => {
                      if (node) rowRefs.current.set(task.id, node);
                      else rowRefs.current.delete(task.id);
                    }}
                    task={task}
                    now={now}
                    focused={task.id === focusedId}
                    selected={selected.has(task.id)}
                    showSource={groupBy !== "note"}
                    onFocus={(event) => onRowClick(task.id, event)}
                  />
                ))}
              </ul>
            </section>
          ))}
          <p className="text-muted-foreground text-center text-xs">
            <Trans>
              J and K move, X marks done, T due today, M due tomorrow, 1 to 4
              set priority, Enter opens the note. Cmd-click or Shift-click to
              select several.
            </Trans>
          </p>
        </div>
      </div>
      {selected.size > 0 && (
        <BulkBar
          ids={[...selected]}
          now={now}
          onClear={() => setSelected(new Set())}
        />
      )}
    </div>
  );
}

function BulkBar({
  ids,
  now,
  onClear,
}: {
  ids: string[];
  now: Date;
  onClear: () => void;
}) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const bulk = useBulkTaskActions();
  const count = ids.length;
  const button =
    "hover:bg-accent rounded-md px-2 py-1 text-xs transition-colors";

  return (
    <div
      role="toolbar"
      aria-label={t`Selected tasks`}
      className="border-border bg-popover absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl border px-2 py-1.5 shadow-lg"
    >
      <span className="px-2 text-xs font-medium tabular-nums">
        <Trans>{count} selected</Trans>
      </span>
      <span className="bg-border mx-1 h-4 w-px" />
      <button
        type="button"
        className={button}
        onClick={() => {
          bulk.setStatus(ids, "done");
          onClear();
        }}
      >
        <Trans>Mark done</Trans>
      </button>
      <button
        type="button"
        className={button}
        onClick={() => bulk.setDue(ids, dueKey(0, now))}
      >
        <Trans>Today</Trans>
      </button>
      <button
        type="button"
        className={button}
        onClick={() => bulk.setDue(ids, dueKey(1, now))}
      >
        <Trans>Tomorrow</Trans>
      </button>
      <button
        type="button"
        className={button}
        onClick={() => bulk.setDue(ids, dueKey(7, now))}
      >
        <Trans>Next week</Trans>
      </button>
      <button
        type="button"
        className={button}
        onClick={() => bulk.setDue(ids, null)}
      >
        <Trans>No date</Trans>
      </button>
      <Select
        value=""
        onValueChange={(value) =>
          bulk.setPriority(ids, (value === "none" ? "" : value) as TaskPriority)
        }
      >
        <SelectTrigger
          aria-label={t`Set priority`}
          className="h-7 w-28 border-none bg-transparent text-xs shadow-none focus:ring-0"
        >
          <SelectValue placeholder={t`Priority`} />
        </SelectTrigger>
        <SelectContent>
          {[...PRIORITIES, "" as const].map((priority) => (
            <SelectItem key={priority || "none"} value={priority || "none"}>
              <span
                className={cn([
                  "mr-2 inline-block size-2 rounded-full",
                  PRIORITY_DOT[priority],
                ])}
              />
              {labels.priority[priority]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <button
        type="button"
        aria-label={t`Clear selection`}
        onClick={onClear}
        className="text-muted-foreground hover:bg-accent hover:text-foreground flex size-6 items-center justify-center rounded-md"
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}

function TasksBoard({ tasks, now }: { tasks: TaskItem[]; now: Date }) {
  const labels = useTaskLabels();
  const { setStatus } = useTaskActions();
  const { scope } = useTasksPrefs();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const columns: readonly TaskStatus[] = scope === "done" ? ["done"] : STATUSES;

  return (
    <div className="flex flex-1 gap-4 overflow-x-auto px-6 py-4">
      {columns.map((status) => {
        const column = tasks
          .filter((task) => task.status === status)
          .sort((a, b) => (a.dueDate ?? "~").localeCompare(b.dueDate ?? "~"));
        return (
          <section
            key={status}
            aria-label={labels.status[status]}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE)) return;
              event.preventDefault();
              setOver(status);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(event) => {
              const id = event.dataTransfer.getData(TASK_DRAG_TYPE);
              setOver(null);
              if (id) setStatus(id, status);
            }}
            className={cn([
              "bg-muted/40 flex w-72 shrink-0 flex-col gap-2 rounded-xl p-3 transition-colors",
              over === status && "bg-accent",
            ])}
          >
            <h2 className="text-muted-foreground flex items-center justify-between px-1 text-xs font-medium tracking-wider uppercase">
              {labels.status[status]}
              <span className="tabular-nums">{column.length}</span>
            </h2>
            <ul className="flex min-h-12 flex-col gap-2 overflow-y-auto">
              {column.map((task) => (
                <li
                  key={task.id}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
                    event.dataTransfer.setData("text/plain", task.text);
                  }}
                  onDoubleClick={() => openTaskSource(task)}
                  className="border-border bg-card flex cursor-grab flex-col gap-2 rounded-lg border p-3 shadow-xs"
                >
                  <div className="flex items-start gap-2">
                    <StatusBox
                      task={task}
                      onToggle={() =>
                        setStatus(
                          task.id,
                          task.status === "done" ? "todo" : "done",
                        )
                      }
                    />
                    <span
                      className={cn([
                        "min-w-0 flex-1 text-sm",
                        task.status === "done" &&
                          "text-muted-foreground line-through",
                      ])}
                    >
                      {task.text}
                    </span>
                    <TaskMenu task={task} />
                  </div>
                  <div className="flex items-center gap-2 pl-6">
                    {task.priority && (
                      <span className="text-muted-foreground text-xs">
                        {labels.priority[task.priority]}
                      </span>
                    )}
                    <DueChip task={task} now={now} />
                    {task.sourceTitle && (
                      <button
                        type="button"
                        onClick={() => openTaskSource(task)}
                        className="text-muted-foreground hover:text-foreground ml-auto max-w-32 truncate text-xs"
                      >
                        {task.sourceTitle}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
