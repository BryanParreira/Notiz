import { Trans } from "@lingui/react/macro";
import { useMemo, useState } from "react";

import { cn } from "@notiz/utils";

import { TASK_DRAG_TYPE, taskDragProps } from "./drag-data";
import { useTaskActions, useTaskItems } from "./hooks";
import { compareTasks, type TaskItem } from "./model";
import { openTaskSource, StatusBox } from "./task-row";

/** Makes an element accept dropped tasks; dropping sets the due date. */
export function useTaskDateDrop(dateKey: string) {
  const { setDue } = useTaskActions();
  const [over, setOver] = useState(false);

  const props = {
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(TASK_DRAG_TYPE)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      if (!over) setOver(true);
    },
    onDragLeave: (event: React.DragEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && event.currentTarget.contains(next)) return;
      setOver(false);
    },
    onDrop: (event: React.DragEvent) => {
      const id = event.dataTransfer.getData(TASK_DRAG_TYPE);
      setOver(false);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      setDue(id, dateKey);
    },
  };

  return { over, props };
}

/** Open tasks grouped by their due day (yyyy-MM-dd). */
export function useOpenTasksByDay(): Record<string, TaskItem[]> {
  const items = useTaskItems();
  return useMemo(() => {
    const byDay: Record<string, TaskItem[]> = {};
    for (const task of [...items].sort(compareTasks)) {
      if (task.status === "done" || !task.dueDate) continue;
      const key = task.dueDate.slice(0, 10);
      (byDay[key] ??= []).push(task);
    }
    return byDay;
  }, [items]);
}

/** A small task row for calendar days; drag it to another day to move it. */
export function TaskChip({ task }: { task: TaskItem }) {
  const { setStatus } = useTaskActions();
  return (
    <div
      {...taskDragProps(task)}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={() => openTaskSource(task)}
      title={
        task.sourceTitle ? `${task.text} · ${task.sourceTitle}` : task.text
      }
      className="hover:bg-accent flex min-w-0 shrink-0 cursor-grab items-center gap-1.5 rounded px-1 py-0.5 text-xs"
    >
      <StatusBox task={task} onToggle={() => setStatus(task.id, "done")} />
      <span className="text-foreground truncate">{task.text}</span>
    </div>
  );
}

/** Calendar sidebar list of open tasks with no date, ready to drag onto a day. */
export function UnscheduledTasks() {
  const items = useTaskItems();
  const tasks = useMemo(
    () =>
      items
        .filter((task) => task.status !== "done" && !task.dueDate)
        .sort(compareTasks)
        .slice(0, 30),
    [items],
  );
  if (tasks.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">
        <Trans>Unscheduled tasks</Trans>
      </h3>
      <p className="text-muted-foreground text-xs">
        <Trans>Drag a task onto a day to give it a due date.</Trans>
      </p>
      <div className="flex flex-col gap-0.5">
        {tasks.map((task) => (
          <TaskChip key={task.id} task={task} />
        ))}
      </div>
    </section>
  );
}

export function dropHighlight(over: boolean) {
  return cn(over && "bg-primary/10 ring-primary/40 ring-2 ring-inset");
}

export { TASK_DRAG_TYPE, taskDragProps };
