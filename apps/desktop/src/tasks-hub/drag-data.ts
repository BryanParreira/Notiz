import type { TaskItem } from "./model";

/** Drag type for tasks; the payload is the task's row id. */
export const TASK_DRAG_TYPE = "application/x-notiz-task";

export function taskDragProps(task: TaskItem) {
  return {
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.setData(TASK_DRAG_TYPE, task.id);
      event.dataTransfer.setData("text/plain", task.text);
      event.dataTransfer.effectAllowed = "move";
    },
  };
}

