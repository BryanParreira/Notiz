import { Trans, useLingui } from "@lingui/react/macro";
import { format } from "date-fns";
import {
  CalendarIcon,
  CheckIcon,
  CircleDashedIcon,
  FileTextIcon,
  FlagIcon,
  MoreHorizontalIcon,
} from "lucide-react";
import { forwardRef } from "react";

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
import { cn } from "@notiz/utils";

import { taskDragProps } from "./drag-data";
import { useTaskActions } from "./hooks";
import { PRIORITY_DOT, useTaskLabels } from "./labels";
import {
  dueBucket,
  dueKey,
  parseDue,
  PRIORITIES,
  STATUSES,
  type TaskItem,
  type TaskPriority,
  type TaskStatus,
} from "./model";

import { useTabs } from "~/store/zustand/tabs";

export function openTaskSource(task: TaskItem) {
  if (!task.sourceType.startsWith("session")) return;
  useTabs.getState().openCurrent({ type: "sessions", id: task.sourceId });
}

export function StatusBox({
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
        "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
        done
          ? "border-primary bg-primary text-primary-foreground"
          : "border-muted-foreground/50 hover:border-primary",
      ])}
    >
      {done ? (
        <CheckIcon size={12} />
      ) : task.status === "in_progress" ? (
        <CircleDashedIcon size={10} className="text-primary" />
      ) : null}
    </button>
  );
}

export function DueChip({ task, now }: { task: TaskItem; now: Date }) {
  const labels = useTaskLabels();
  const date = parseDue(task.dueDate);
  if (!date) return null;
  const bucket = dueBucket(task.dueDate, now);
  const text =
    bucket === "today" || bucket === "tomorrow"
      ? labels.due[bucket]
      : format(date, "MMM d");
  return (
    <span
      className={cn([
        "inline-flex shrink-0 items-center gap-1 text-xs tabular-nums",
        bucket === "overdue" && task.status !== "done"
          ? "text-red-600 dark:text-red-400"
          : "text-muted-foreground",
      ])}
    >
      <CalendarIcon size={12} />
      {text}
    </span>
  );
}

export function TaskMenu({ task }: { task: TaskItem }) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setStatus, setPriority, setDue } = useTaskActions();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t`Task options`}
          onClick={(event) => event.stopPropagation()}
          className="text-muted-foreground hover:bg-accent hover:text-foreground flex size-6 shrink-0 items-center justify-center rounded-md transition-colors"
        >
          <MoreHorizontalIcon size={14} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>
          <Trans>Status</Trans>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={task.status}
          onValueChange={(value) => setStatus(task.id, value as TaskStatus)}
        >
          {STATUSES.map((status) => (
            <DropdownMenuRadioItem key={status} value={status}>
              {labels.status[status]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>
          <Trans>Priority</Trans>
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={task.priority}
          onValueChange={(value) => setPriority(task.id, value as TaskPriority)}
        >
          {[...PRIORITIES, "" as const].map((priority) => (
            <DropdownMenuRadioItem key={priority || "none"} value={priority}>
              <span
                className={cn([
                  "mr-2 inline-block size-2 rounded-full",
                  PRIORITY_DOT[priority],
                ])}
              />
              {labels.priority[priority]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>
          <Trans>Due</Trans>
        </DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => setDue(task.id, dueKey(0))}>
          <Trans>Today</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDue(task.id, dueKey(1))}>
          <Trans>Tomorrow</Trans>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDue(task.id, dueKey(7))}>
          <Trans>Next week</Trans>
        </DropdownMenuItem>
        <div
          className="px-2 py-1.5"
          onKeyDown={(event) => event.stopPropagation()}
        >
          <input
            type="date"
            aria-label={t`Due date`}
            value={task.dueDate?.slice(0, 10) ?? ""}
            onChange={(event) => setDue(task.id, event.target.value || null)}
            className="border-input bg-background w-full rounded-md border px-2 py-1 text-xs"
          />
        </div>
        {task.dueDate && (
          <DropdownMenuItem onSelect={() => setDue(task.id, null)}>
            <Trans>Remove due date</Trans>
          </DropdownMenuItem>
        )}
        {task.sourceType.startsWith("session") && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openTaskSource(task)}>
              <FileTextIcon size={14} className="mr-2" />
              <Trans>Open note</Trans>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type RowProps = {
  task: TaskItem;
  now: Date;
  focused: boolean;
  selected?: boolean;
  showSource: boolean;
  onFocus: (event: React.MouseEvent) => void;
};

export const TaskRow = forwardRef<HTMLLIElement, RowProps>(function TaskRow(
  { task, now, focused, selected = false, showSource, onFocus },
  ref,
) {
  const { setStatus } = useTaskActions();
  const labels = useTaskLabels();
  const done = task.status === "done";

  return (
    <li
      ref={ref}
      data-task-id={task.id}
      {...taskDragProps(task)}
      aria-selected={selected || focused}
      onClick={onFocus}
      onDoubleClick={() => openTaskSource(task)}
      className={cn([
        "group flex items-center gap-3 px-4 py-2.5 transition-colors",
        selected
          ? "bg-primary/10"
          : focused
            ? "bg-accent"
            : "hover:bg-accent/50",
        selected && focused && "ring-primary/40 ring-1 ring-inset",
      ])}
    >
      <StatusBox
        task={task}
        onToggle={() => setStatus(task.id, done ? "todo" : "done")}
      />
      {task.priority && (
        <FlagIcon
          size={12}
          aria-label={labels.priority[task.priority]}
          className={cn([
            "shrink-0",
            task.priority === "urgent" && "text-red-500",
            task.priority === "high" && "text-orange-500",
            task.priority === "medium" && "text-amber-500",
            task.priority === "low" && "text-sky-500",
          ])}
        />
      )}
      <span
        className={cn([
          "min-w-0 flex-1 truncate text-sm",
          done ? "text-muted-foreground line-through" : "text-foreground",
        ])}
      >
        {task.text}
      </span>
      {showSource && task.sourceTitle && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openTaskSource(task);
          }}
          className="text-muted-foreground hover:text-foreground max-w-48 shrink-0 truncate text-xs transition-colors"
        >
          {task.sourceTitle}
        </button>
      )}
      <DueChip task={task} now={now} />
      <TaskMenu task={task} />
    </li>
  );
});
