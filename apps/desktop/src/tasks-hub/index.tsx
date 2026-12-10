import { Trans, useLingui } from "@lingui/react/macro";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  CalendarIcon,
  CheckIcon,
  ChevronRightIcon,
  KanbanSquareIcon,
  LayersIcon,
  ListChecksIcon,
  ListIcon,
  ListFilterIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { forwardRef, useEffect, useMemo, useRef, useState } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@notiz/ui/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@notiz/ui/components/ui/select";
import { cn } from "@notiz/utils";

import {
  DuePicker,
  NoteChip,
  noteColor,
  PriorityBars,
  PriorityPicker,
  StatusPicker,
} from "./cells";
import { TASK_DRAG_TYPE, taskDragProps } from "./drag-data";
import { useBulkTaskActions, useTaskActions, useTaskItems } from "./hooks";
import { PRIORITY_DOT, useTaskLabels } from "./labels";
import {
  dueKey,
  filterTasks,
  type GroupBy,
  groupTasks,
  notesWithTasks,
  overdueIds,
  PRIORITIES,
  rangeIds,
  scopeTasks,
  type SortBy,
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
} from "./task-row";

import { StandardTabWrapper } from "~/shared/main";
import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";

export { openTasksTab } from "./open-tasks-tab";

// Priority, status, task, note, due date, state, menu.
const GRID =
  "grid grid-cols-[1.75rem_1.5rem_minmax(0,1fr)_minmax(0,11rem)_8.5rem_7.5rem_1.75rem] items-center gap-x-2";

const iconButton =
  "text-muted-foreground hover:bg-accent hover:text-foreground flex size-8 items-center justify-center rounded-md transition-colors";

export function TabContentTasks() {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const items = useTaskItems();
  const prefs = useTasksPrefs();
  const { view, groupBy, sortBy, scope, noteId, query, set } = prefs;
  const now = useMemo(() => new Date(), [items]);
  const [searching, setSearching] = useState(false);

  const visible = useMemo(() => {
    const scoped = scopeTasks(items, scope, now, {
      keepDone: view === "board",
    });
    const inNote = noteId
      ? scoped.filter((task) => task.sourceId === noteId)
      : scoped;
    return filterTasks(inNote, { query });
  }, [items, scope, now, view, noteId, query]);

  const savedView = prefs.savedViews.find((v) => v.id === prefs.savedViewId);
  const noteTitle = noteId
    ? (items.find((task) => task.sourceId === noteId)?.sourceTitle ?? t`Note`)
    : null;
  const title = savedView?.name ?? noteTitle ?? labels.scope[scope];
  const filterCount =
    (scope !== "all" && !savedView ? 1 : 0) +
    (noteId ? 1 : 0) +
    (query ? 1 : 0);

  return (
    <StandardTabWrapper>
      <div className="flex h-full flex-col">
        <header
          data-tauri-drag-region
          className="flex h-14 shrink-0 items-center gap-1 px-5"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {noteId && (
              <span
                className={cn([
                  "size-2 shrink-0 rounded-full",
                  noteColor(noteId),
                ])}
              />
            )}
            <h1 className="text-foreground truncate text-[15px] font-semibold">
              {title}
            </h1>
            <span className="text-muted-foreground text-sm tabular-nums">
              {visible.length}
            </span>
          </div>

          <FilterMenu count={filterCount} items={items} />

          <div className="bg-muted/60 flex h-8 items-center rounded-lg p-0.5">
            {(["list", "board"] as const).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={view === option}
                aria-label={option === "list" ? t`List` : t`Board`}
                title={option === "list" ? t`List` : t`Board`}
                onClick={() => set({ view: option })}
                className={cn([
                  "flex h-7 w-8 items-center justify-center rounded-md transition-colors",
                  view === option
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                ])}
              >
                {option === "list" ? (
                  <ListIcon size={15} />
                ) : (
                  <KanbanSquareIcon size={15} />
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={t`Sort`}
                  title={t`Sort: ${labels.sortBy[sortBy]}`}
                >
                  <ArrowUpDownIcon size={15} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuLabel>
                  <Trans>Sort by</Trans>
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={sortBy}
                  onValueChange={(value) => set({ sortBy: value as SortBy })}
                >
                  {(["due", "priority", "title", "note"] as const).map(
                    (option) => (
                      <DropdownMenuRadioItem key={option} value={option}>
                        {labels.sortBy[option]}
                      </DropdownMenuRadioItem>
                    ),
                  )}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {view === "list" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={t`Group`}
                    title={t`Group: ${labels.groupBy[groupBy]}`}
                  >
                    <LayersIcon size={15} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>
                    <Trans>Group by</Trans>
                  </DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={groupBy}
                    onValueChange={(value) =>
                      set({ groupBy: value as GroupBy })
                    }
                  >
                    {(["priority", "due", "note", "status", "none"] as const).map(
                      (option) => (
                        <DropdownMenuRadioItem key={option} value={option}>
                          {labels.groupBy[option]}
                        </DropdownMenuRadioItem>
                      ),
                    )}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          <button
            type="button"
            onClick={() => set({ composing: true, view: "list" })}
            className="border-border hover:bg-accent text-foreground flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-sm transition-colors"
          >
            <PlusIcon size={15} />
            <Trans>New</Trans>
          </button>

          {searching || query ? (
            <label className="border-input bg-card ml-1 flex h-8 items-center gap-2 rounded-lg border px-2">
              <SearchIcon size={14} className="text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(event) => set({ query: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    set({ query: "" });
                    setSearching(false);
                  }
                }}
                onBlur={() => !query && setSearching(false)}
                placeholder={t`Search tasks`}
                aria-label={t`Search tasks`}
                className="w-40 bg-transparent text-sm outline-hidden"
              />
            </label>
          ) : (
            <button
              type="button"
              className={iconButton}
              aria-label={t`Search tasks`}
              title={t`Search tasks`}
              onClick={() => setSearching(true)}
            >
              <SearchIcon size={15} />
            </button>
          )}
        </header>

        {items.length === 0 && !prefs.composing ? (
          <EmptyTasks />
        ) : view === "board" ? (
          <TasksBoard tasks={visible} now={now} />
        ) : (
          <TasksTable
            tasks={visible}
            groupBy={groupBy}
            sortBy={sortBy}
            now={now}
            allItems={items}
          />
        )}
      </div>
    </StandardTabWrapper>
  );
}

function FilterMenu({ count, items }: { count: number; items: TaskItem[] }) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { scope, noteId, openScope, openNote, set } = useTasksPrefs();
  const notes = useMemo(() => notesWithTasks(items).slice(0, 12), [items]);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t`Filter`}
          title={t`Filter`}
          className={cn([
            iconButton,
            "w-auto gap-1.5 px-2",
            count > 0 && "text-foreground",
          ])}
        >
          <ListFilterIcon size={15} />
          {count > 0 && (
            <span className="bg-foreground text-background flex size-4 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums">
              {count}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <Trans>When</Trans>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={scope}
          onValueChange={(value) =>
            set({ scope: value as typeof scope, savedViewId: null })
          }
        >
          {(
            [
              "all",
              "today",
              "upcoming",
              "overdue",
              "no_date",
              "everything",
              "done",
            ] as const
          ).map((option) => (
            <DropdownMenuRadioItem key={option} value={option}>
              {labels.scope[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {notes.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>
              <Trans>Note</Trans>
            </DropdownMenuLabel>
            {notes.map((note) => (
              <DropdownMenuItem
                key={note.id}
                onSelect={() =>
                  noteId === note.id
                    ? set({ noteId: null, savedViewId: null })
                    : openNote(note.id)
                }
              >
                <span
                  className={cn([
                    "mr-2 size-2 shrink-0 rounded-full",
                    noteColor(note.id),
                  ])}
                />
                <span className="min-w-0 flex-1 truncate">{note.title}</span>
                {noteId === note.id && <CheckIcon size={14} />}
              </DropdownMenuItem>
            ))}
          </>
        )}
        {count > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openScope("all")}>
              <XIcon size={14} className="mr-2" />
              <Trans>Clear filters</Trans>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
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
          Press New, or type [ ] at the start of a line in any note. Every task
          shows up here.
        </Trans>
      </p>
    </div>
  );
}

function StatusCircle({
  task,
  onToggle,
}: {
  task: TaskItem;
  onToggle: () => void;
}) {
  const { t } = useLingui();
  const done = task.status === "done";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? t`Mark as not done` : t`Mark as done`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn([
        "flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors",
        done
          ? "border-primary bg-primary text-primary-foreground"
          : task.status === "in_progress"
            ? "border-dashed border-amber-500 hover:border-solid"
            : "border-muted-foreground/60 hover:border-foreground",
      ])}
    >
      {done && <CheckIcon size={11} strokeWidth={3} />}
    </button>
  );
}

function NewTaskRow({ onClose }: { onClose: () => void }) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const store = main.UI.useStore(main.STORE_ID);
  const indexes = main.UI.useIndexes(main.STORE_ID);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => parseQuickTask(value), [value]);
  const inputRef = useRef<HTMLInputElement>(null);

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
      inputRef.current?.focus();
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className={cn([GRID, "bg-accent/40 h-11 rounded-lg px-2"])}
    >
      <span className="flex justify-center">
        <PriorityBars priority={parsed.priority} />
      </span>
      <span className="border-muted-foreground/50 size-[18px] rounded-full border-[1.5px] border-dashed" />
      <input
        ref={inputRef}
        autoFocus
        value={value}
        disabled={busy}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onClose();
        }}
        onBlur={() => {
          if (!value.trim()) onClose();
        }}
        placeholder={t`Task name, like "Send invoice fri !high"`}
        aria-label={t`New task`}
        className="placeholder:text-muted-foreground/70 min-w-0 bg-transparent text-sm outline-hidden"
      />
      <span className="text-muted-foreground truncate px-2 text-xs">
        <Trans>Today's capture note</Trans>
      </span>
      <span className="text-muted-foreground flex items-center gap-1.5 px-2 text-xs tabular-nums">
        <CalendarIcon size={13} />
        {parsed.due ?? <Trans>No date</Trans>}
      </span>
      <span className="text-muted-foreground px-2 text-xs">
        {parsed.priority ? labels.priority[parsed.priority] : null}
      </span>
      <span />
    </form>
  );
}

type RowProps = {
  task: TaskItem;
  now: Date;
  focused: boolean;
  selected: boolean;
  onPress: (event: React.MouseEvent) => void;
};

const TableRow = forwardRef<HTMLDivElement, RowProps>(function TableRow(
  { task, now, focused, selected, onPress },
  ref,
) {
  const { setStatus } = useTaskActions();
  const done = task.status === "done";
  return (
    <div
      ref={ref}
      role="option"
      aria-selected={selected || focused}
      data-task-id={task.id}
      {...taskDragProps(task)}
      onClick={onPress}
      onDoubleClick={() => openTaskSource(task)}
      className={cn([
        GRID,
        "group/row h-11 cursor-default rounded-lg px-2 transition-colors",
        selected
          ? "bg-primary/10"
          : focused
            ? "bg-accent"
            : "hover:bg-accent/50",
        selected && focused && "ring-primary/40 ring-1 ring-inset",
      ])}
    >
      <span className="flex justify-center">
        <PriorityPicker task={task} />
      </span>
      <StatusCircle
        task={task}
        onToggle={() => setStatus(task.id, done ? "todo" : "done")}
      />
      <span
        className={cn([
          "truncate text-sm",
          done ? "text-muted-foreground line-through" : "text-foreground",
        ])}
      >
        {task.text}
      </span>
      <span className="min-w-0">
        <NoteChip task={task} />
      </span>
      <span className="min-w-0">
        <DuePicker task={task} now={now} />
      </span>
      <span className="min-w-0">
        <StatusPicker task={task} />
      </span>
      <span className="opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
        <TaskMenu task={task} />
      </span>
    </div>
  );
});

const PRIORITY_KEYS: Record<string, (typeof PRIORITIES)[number] | ""> = {
  "1": "urgent",
  "2": "high",
  "3": "medium",
  "4": "low",
  "0": "",
};

function ColumnHeader({
  label,
  sort,
  className,
}: {
  label: React.ReactNode;
  sort?: SortBy;
  className?: string;
}) {
  const { sortBy, set } = useTasksPrefs();
  if (!sort) {
    return <span className={cn(["px-2", className])}>{label}</span>;
  }
  return (
    <button
      type="button"
      onClick={() => set({ sortBy: sort })}
      className={cn([
        "hover:text-foreground flex items-center gap-1 px-2 text-left transition-colors",
        sortBy === sort && "text-foreground",
        className,
      ])}
    >
      {label}
      {sortBy === sort && <ArrowDownIcon size={12} />}
    </button>
  );
}

function TasksTable({
  tasks,
  groupBy,
  sortBy,
  now,
  allItems,
}: {
  tasks: TaskItem[];
  groupBy: GroupBy;
  sortBy: SortBy;
  now: Date;
  allItems: TaskItem[];
}) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setPriority } = useTaskActions();
  const bulk = useBulkTaskActions();
  const { collapsed, toggleGroup, composing, set } = useTasksPrefs();
  const groups = useMemo(
    () => groupTasks(tasks, groupBy, now, sortBy),
    [tasks, groupBy, now, sortBy],
  );
  const isOpen = (key: string) => !collapsed.includes(`${groupBy}:${key}`);
  const flat = useMemo(
    () =>
      groups.flatMap((group) =>
        collapsed.includes(`${groupBy}:${group.key}`) ? [] : group.tasks,
      ),
    [groups, collapsed, groupBy],
  );
  const order = useMemo(() => flat.map((task) => task.id), [flat]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const anchorRef = useRef<string | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const overdueCount = useMemo(
    () => overdueIds(allItems, now).length,
    [allItems, now],
  );

  const focusedIndex = flat.findIndex((task) => task.id === focusedId);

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

  const onRowPress = (id: string, event: React.MouseEvent) => {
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
      case "none":
        return t`All`;
    }
  };

  const groupIcon = (key: string, sample: TaskItem) => {
    switch (groupBy) {
      case "priority":
        return <PriorityBars priority={key as TaskPriority} />;
      case "note":
        return (
          <span
            className={cn([
              "size-2 rounded-full",
              noteColor(sample.sourceId),
            ])}
          />
        );
      case "due":
        return <CalendarIcon size={13} />;
      default:
        return null;
    }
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
    if (event.key === "n" || event.key === "c") {
      set({ composing: true });
      event.preventDefault();
      return;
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
      if (targets.length === 1) {
        setPriority(targets[0], PRIORITY_KEYS[event.key]);
      } else bulk.setPriority(targets, PRIORITY_KEYS[event.key]);
      event.preventDefault();
    }
  };

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className={cn([
          GRID,
          "text-muted-foreground border-border mx-5 h-9 shrink-0 border-b px-2 text-xs",
        ])}
      >
        <ColumnHeader
          label={<Trans>Task</Trans>}
          sort="title"
          className="col-span-3 pl-1"
        />
        <ColumnHeader label={<Trans>Note</Trans>} sort="note" />
        <ColumnHeader label={<Trans>Due date</Trans>} sort="due" />
        <ColumnHeader label={<Trans>Status</Trans>} />
        <span />
      </div>
      <div
        tabIndex={0}
        onKeyDown={onKeyDown}
        role="listbox"
        aria-label={t`Tasks`}
        aria-multiselectable
        className="flex-1 overflow-y-auto px-5 pt-2 pb-24 outline-hidden"
      >
        {composing && <NewTaskRow onClose={() => set({ composing: false })} />}
        {tasks.length === 0 && !composing && (
          <p className="text-muted-foreground p-10 text-center text-sm">
            <Trans>Nothing here.</Trans>
          </p>
        )}
        {groups.map((group) => {
          const open = isOpen(group.key);
          const showHeader = groupBy !== "none";
          return (
            <section key={group.key || "none"} className="mt-1.5">
              {showHeader && (
                <div className="bg-muted/60 hover:bg-muted group/head flex h-9 items-center gap-2 rounded-lg px-2 transition-colors">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleGroup(`${groupBy}:${group.key}`)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-sm"
                  >
                    <ChevronRightIcon
                      size={14}
                      className={cn([
                        "text-muted-foreground shrink-0 transition-transform",
                        open && "rotate-90",
                      ])}
                    />
                    <span className="text-muted-foreground flex w-4 justify-center">
                      {groupIcon(group.key, group.tasks[0])}
                    </span>
                    <span className="text-foreground truncate font-medium">
                      {groupLabel(group.key, group.tasks[0])}
                    </span>
                    <span className="bg-muted text-muted-foreground rounded-md px-1.5 text-xs tabular-nums">
                      {group.tasks.length}
                    </span>
                  </button>
                  {groupBy === "due" &&
                    group.key === "overdue" &&
                    overdueCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          bulk.setDue(
                            overdueIds(allItems, now),
                            dueKey(0, now),
                          )
                        }
                        className="text-primary hover:bg-accent rounded-md px-2 py-0.5 text-xs"
                      >
                        <Trans>Move all to today</Trans>
                      </button>
                    )}
                </div>
              )}
              {open && (
                <div className="mt-0.5 flex flex-col">
                  {group.tasks.map((task) => (
                    <TableRow
                      key={task.id}
                      ref={(node) => {
                        if (node) rowRefs.current.set(task.id, node);
                        else rowRefs.current.delete(task.id);
                      }}
                      task={task}
                      now={now}
                      focused={task.id === focusedId}
                      selected={selected.has(task.id)}
                      onPress={(event) => onRowPress(task.id, event)}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {tasks.length > 0 && (
          <p className="text-muted-foreground/70 mt-8 text-center text-xs">
            <Trans>
              N new task, J and K move, X done, T today, M tomorrow, 1 to 4
              priority, Enter opens the note. Cmd-click or Shift-click selects
              several.
            </Trans>
          </p>
        )}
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
