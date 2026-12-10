import { Trans, useLingui } from "@lingui/react/macro";
import { ListChecksIcon, SearchIcon } from "lucide-react";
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
import { useTaskActions, useTaskItems } from "./hooks";
import { useTaskLabels } from "./labels";
import {
  filterTasks,
  type GroupBy,
  groupTasks,
  PRIORITIES,
  STATUSES,
  type TaskItem,
  type TaskStatus,
} from "./model";
import { useTasksPrefs } from "./prefs";
import {
  DueChip,
  openTaskSource,
  StatusBox,
  TaskMenu,
  TaskRow,
} from "./task-row";

import { StandardTabWrapper } from "~/shared/main";

export { openTasksTab } from "./open-tasks-tab";

export function TabContentTasks() {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const items = useTaskItems();
  const { view, groupBy, showDone, set } = useTasksPrefs();
  const [query, setQuery] = useState("");
  const now = useMemo(() => new Date(), [items]);

  const visible = useMemo(
    () => filterTasks(items, { showDone, query }),
    [items, showDone, query],
  );
  const openCount = items.filter((task) => task.status !== "done").length;

  return (
    <StandardTabWrapper>
      <div className="flex h-full flex-col">
        <header
          data-tauri-drag-region
          className="border-border flex flex-wrap items-center gap-3 border-b px-6 pt-6 pb-4"
        >
          <div className="flex min-w-0 flex-1 items-baseline gap-3">
            <h1 className="font-display text-foreground text-3xl leading-none">
              <Trans>Tasks</Trans>
            </h1>
            <span className="text-muted-foreground text-sm">
              <Trans>{openCount} open</Trans>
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
                {option === "list" ? <Trans>List</Trans> : <Trans>Board</Trans>}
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
          <label className="text-muted-foreground flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={showDone}
              onChange={(event) => set({ showDone: event.target.checked })}
            />
            <Trans>Show done</Trans>
          </label>
        </header>

        {items.length === 0 ? (
          <EmptyTasks />
        ) : view === "board" ? (
          <TasksBoard tasks={visible} now={now} />
        ) : (
          <TasksList tasks={visible} groupBy={groupBy} now={now} />
        )}
      </div>
    </StandardTabWrapper>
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
          Type [ ] at the start of a line in any note to make a task. Every task
          shows up here.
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
}: {
  tasks: TaskItem[];
  groupBy: GroupBy;
  now: Date;
}) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setStatus, setPriority } = useTaskActions();
  const groups = useMemo(
    () => groupTasks(tasks, groupBy, now),
    [tasks, groupBy, now],
  );
  const flat = useMemo(() => groups.flatMap((group) => group.tasks), [groups]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLLIElement>());

  const focusedIndex = flat.findIndex((task) => task.id === focusedId);

  useEffect(() => {
    if (focusedId) {
      rowRefs.current.get(focusedId)?.scrollIntoView({ block: "nearest" });
    }
  }, [focusedId]);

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

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;
    const move = (delta: number) => {
      if (flat.length === 0) return;
      const start =
        focusedIndex === -1 ? (delta > 0 ? -1 : flat.length) : focusedIndex;
      const next = Math.min(flat.length - 1, Math.max(0, start + delta));
      setFocusedId(flat[next].id);
      event.preventDefault();
    };
    const focused = focusedIndex === -1 ? null : flat[focusedIndex];

    if (event.key === "j" || event.key === "ArrowDown") return move(1);
    if (event.key === "k" || event.key === "ArrowUp") return move(-1);
    if (!focused) return;
    if (event.key === "x") {
      setStatus(focused.id, focused.status === "done" ? "todo" : "done");
      event.preventDefault();
    } else if (event.key === "Enter") {
      openTaskSource(focused);
      event.preventDefault();
    } else if (event.key in PRIORITY_KEYS) {
      setPriority(focused.id, PRIORITY_KEYS[event.key]);
      event.preventDefault();
    }
  };

  if (tasks.length === 0) {
    return (
      <p className="text-muted-foreground p-8 text-center text-sm">
        <Trans>No tasks match.</Trans>
      </p>
    );
  }

  return (
    <div
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label={t`Task list`}
      className="scroll-fade-y flex-1 overflow-y-auto px-6 py-4 outline-hidden"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        {groups.map((group) => (
          <section key={group.key || "none"} className="flex flex-col gap-2">
            <h2 className="text-muted-foreground flex items-center gap-2 text-xs font-medium tracking-wider uppercase">
              {groupLabel(group.key, group.tasks[0])}
              <span className="tabular-nums opacity-70">
                {group.tasks.length}
              </span>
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
                  showSource={groupBy !== "note"}
                  onFocus={() => setFocusedId(task.id)}
                />
              ))}
            </ul>
          </section>
        ))}
        <p className="text-muted-foreground text-center text-xs">
          <Trans>
            J and K move, X marks done, 1 to 4 set priority, Enter opens the
            note.
          </Trans>
        </p>
      </div>
    </div>
  );
}


function TasksBoard({ tasks, now }: { tasks: TaskItem[]; now: Date }) {
  const labels = useTaskLabels();
  const { setStatus } = useTaskActions();
  const { showDone } = useTasksPrefs();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const columns = showDone
    ? STATUSES
    : STATUSES.filter((status) => status !== "done");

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
