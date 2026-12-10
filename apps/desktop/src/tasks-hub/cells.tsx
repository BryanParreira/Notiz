import { Trans, useLingui } from "@lingui/react/macro";
import { format } from "date-fns";
import { CalendarIcon, ChevronDownIcon } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@notiz/ui/components/ui/dropdown-menu";
import { cn } from "@notiz/utils";

import { useTaskActions } from "./hooks";
import { useTaskLabels } from "./labels";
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
import { openTaskSource } from "./task-row";

const BAR_COUNT: Record<TaskPriority, number> = {
  urgent: 3,
  high: 3,
  medium: 2,
  low: 1,
  "": 0,
};

/** Three rising bars, filled up to the priority. */
export function PriorityBars({
  priority,
  className,
}: {
  priority: TaskPriority;
  className?: string;
}) {
  const filled = BAR_COUNT[priority];
  return (
    <span
      aria-hidden
      className={cn(["inline-flex h-3 items-end gap-[2px]", className])}
    >
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          style={{ height: `${5 + bar * 3.5}px` }}
          className={cn([
            "w-[3px] rounded-[1px]",
            bar < filled
              ? priority === "urgent"
                ? "bg-red-500"
                : "bg-foreground/80"
              : "bg-muted-foreground/30",
          ])}
        />
      ))}
    </span>
  );
}

const pill =
  "text-muted-foreground hover:bg-accent hover:text-foreground inline-flex h-7 max-w-full items-center gap-1.5 rounded-md px-2 text-xs transition-colors";

export function PriorityPicker({ task }: { task: TaskItem }) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setPriority } = useTaskActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t`Priority: ${labels.priority[task.priority]}`}
          title={labels.priority[task.priority]}
          onClick={(event) => event.stopPropagation()}
          className="hover:bg-accent flex size-6 shrink-0 items-center justify-center rounded-md"
        >
          <PriorityBars priority={task.priority} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-44">
        <DropdownMenuRadioGroup
          value={task.priority}
          onValueChange={(value) => setPriority(task.id, value as TaskPriority)}
        >
          {[...PRIORITIES, "" as const].map((priority) => (
            <DropdownMenuRadioItem key={priority || "none"} value={priority}>
              <PriorityBars priority={priority} className="mr-2" />
              {labels.priority[priority]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DuePicker({ task, now }: { task: TaskItem; now: Date }) {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const { setDue } = useTaskActions();
  const date = parseDue(task.dueDate);
  const bucket = dueBucket(task.dueDate, now);
  const text = !date
    ? t`Due date`
    : bucket === "today" || bucket === "tomorrow"
      ? labels.due[bucket]
      : format(
          date,
          date.getFullYear() === now.getFullYear() ? "MMM d" : "MMM d, yyyy",
        );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className={cn([
            pill,
            !date && "opacity-60 group-hover/row:opacity-100",
            date &&
              bucket === "overdue" &&
              task.status !== "done" &&
              "text-red-600 dark:text-red-400",
            date && bucket === "today" && "text-foreground",
          ])}
        >
          <CalendarIcon size={13} className="shrink-0" />
          <span className="truncate tabular-nums">{text}</span>
          <ChevronDownIcon size={12} className="shrink-0 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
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
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setDue(task.id, null)}>
              <Trans>Remove due date</Trans>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const STATUS_DOT: Record<TaskStatus, string> = {
  todo: "border-muted-foreground/60",
  in_progress: "border-amber-500 border-dashed",
  done: "border-primary bg-primary",
};

export function StatusPicker({ task }: { task: TaskItem }) {
  const labels = useTaskLabels();
  const { setStatus } = useTaskActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onClick={(event) => event.stopPropagation()}
          className={pill}
        >
          <span
            className={cn([
              "size-2.5 shrink-0 rounded-full border-[1.5px]",
              STATUS_DOT[task.status],
            ])}
          />
          <span className="truncate">{labels.status[task.status]}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40">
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
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// One stable color per note, like Macro's tag dots.
const NOTE_COLORS = [
  "bg-blue-500",
  "bg-emerald-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-cyan-500",
  "bg-lime-500",
  "bg-fuchsia-500",
];

export function noteColor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return NOTE_COLORS[Math.abs(hash) % NOTE_COLORS.length];
}

export function NoteChip({ task }: { task: TaskItem }) {
  if (!task.sourceTitle) return null;
  return (
    <button
      type="button"
      title={task.sourceTitle}
      onClick={(event) => {
        event.stopPropagation();
        openTaskSource(task);
      }}
      className="bg-muted/70 hover:bg-accent text-foreground/80 inline-flex h-6 max-w-full items-center gap-1.5 rounded-md px-2 text-xs transition-colors"
    >
      <span
        className={cn([
          "size-1.5 shrink-0 rounded-full",
          noteColor(task.sourceId),
        ])}
      />
      <span className="truncate">{task.sourceTitle}</span>
    </button>
  );
}
