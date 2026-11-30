import type { TaskStatus } from "@notiz/store";

import type { JSONContent } from "./note";

const id = () => crypto.randomUUID() as string;

export interface TaskSource {
  type: string;
  id: string;
}

export type { TaskStatus } from "@notiz/store";

export interface TaskRecord {
  taskId: string;
  sourceId: string;
  sourceType: string;
  sourceOrder: number;
  status: TaskStatus;
  textPreview: string;
  body: JSONContent[];
  dueDate?: string;
}

export function createTaskId(): string {
  return id();
}

export function createTaskItemId(): string {
  return id();
}

export const DEFAULT_TASK_STATUS: TaskStatus = "todo";

export function isTaskStatus(value: unknown): value is TaskStatus {
  return value === "todo" || value === "in_progress" || value === "done";
}

export function normalizeTaskStatus(
  status: unknown,
  checked?: unknown,
  fallback: TaskStatus = DEFAULT_TASK_STATUS,
): TaskStatus {
  if (status === true) {
    return "done";
  }

  if (status === false) {
    return "todo";
  }

  if (isTaskStatus(status)) {
    return status;
  }

  if (checked === true) {
    return "done";
  }

  if (checked === false) {
    return "todo";
  }

  return fallback;
}

export function getOptionalTaskStatus(
  status: unknown,
  checked?: unknown,
): TaskStatus | null {
  if (status === true) {
    return "done";
  }

  if (status === false) {
    return "todo";
  }

  if (isTaskStatus(status)) {
    return status;
  }

  if (checked === true) {
    return "done";
  }

  if (checked === false) {
    return "todo";
  }

  return null;
}

export function createTaskStatusAttrs(status: TaskStatus) {
  return { status, checked: status === "done" };
}

export function createTaskItemAttrs(
  status: TaskStatus | boolean = DEFAULT_TASK_STATUS,
  taskId = createTaskId(),
  taskItemId = createTaskItemId(),
) {
  const normalizedStatus = normalizeTaskStatus(status);
  return { ...createTaskStatusAttrs(normalizedStatus), taskId, taskItemId };
}

export function getNextTaskStatus(status: TaskStatus): TaskStatus {
  return status === "done" ? "todo" : "done";
}

export function isTaskDone(status: TaskStatus): boolean {
  return status === "done";
}

export function createTaskSourceKey(source: TaskSource): string {
  return `${source.type}:${source.id}`;
}

export function isSameTask(left: TaskRecord, right: TaskRecord): boolean {
  return (
    left.taskId === right.taskId &&
    left.sourceId === right.sourceId &&
    left.sourceType === right.sourceType &&
    left.sourceOrder === right.sourceOrder &&
    left.status === right.status &&
    left.textPreview === right.textPreview &&
    left.dueDate === right.dueDate &&
    JSON.stringify(left.body) === JSON.stringify(right.body)
  );
}

export function normalizeTaskContent(
  content: JSONContent | undefined,
): JSONContent | undefined {
  if (!content) {
    return content;
  }

  return normalizeNode(content, new Set<string>(), new Set<string>(), {
    current: 0,
  }).node;
}

// Normalizing gives a task item without an id a random one, so normalizing the
// same stored text twice looks like a change and makes the editor reload over
// and over. Reusing the result for identical content keeps the ids still.
export function createStableTaskNormalizer() {
  let last: { key: string; value: JSONContent | undefined } | null = null;

  return (content: JSONContent | undefined) => {
    const key = JSON.stringify(content) ?? "";
    if (last?.key !== key) {
      last = { key, value: normalizeTaskContent(content) };
    }
    return last.value;
  };
}

export function extractTasksFromContent(
  content: JSONContent,
  source: TaskSource,
  previousTasks: ReadonlyMap<string, TaskRecord> = new Map(),
): TaskRecord[] {
  const tasks: TaskRecord[] = [];

  walkContent(content, (node) => {
    if (node.type !== "taskItem") {
      return;
    }

    const taskId =
      typeof node.attrs?.taskId === "string" && node.attrs.taskId.trim()
        ? node.attrs.taskId
        : null;
    if (!taskId) {
      return;
    }

    const previousTask = previousTasks.get(taskId);
    tasks.push({
      taskId,
      sourceId: source.id,
      sourceType: source.type,
      sourceOrder: tasks.length,
      status: normalizeTaskStatus(node.attrs?.status, node.attrs?.checked),
      textPreview: getTaskItemTextContent(node),
      body: cloneContentArray(node.content),
      dueDate: previousTask?.dueDate,
    });
  });

  return tasks;
}

export function createTaskItemNode(
  task: TaskRecord,
  taskItemId?: string,
): JSONContent {
  return {
    type: "taskItem",
    attrs: taskItemId
      ? createTaskItemAttrs(task.status, task.taskId, taskItemId)
      : createTaskItemAttrs(task.status, task.taskId),
    content: cloneContentArray(task.body),
  };
}

// Markdown is what decides which tasks a note has. Storage only restores what
// Markdown cannot hold (ids, status), so it never adds, removes or rewrites an
// item: saved notes lose their task ids, and treating unmatched rows as missing
// tasks duplicated the checklist after every restart.
export function hydrateTaskContent(args: {
  content: JSONContent;
  source: TaskSource;
  sourceTasks: TaskRecord[];
}): JSONContent {
  const items: JSONContent[] = [];
  walkContent(args.content, (node) => {
    if (node.type === "taskItem") {
      items.push(node);
    }
  });

  const unused = [...args.sourceTasks].sort(
    (left, right) => left.sourceOrder - right.sourceOrder,
  );
  const matches = new Map<JSONContent, TaskRecord>();
  const claim = (item: JSONContent, isMatch: (task: TaskRecord) => boolean) => {
    const index = unused.findIndex(isMatch);
    if (index !== -1) {
      matches.set(item, unused.splice(index, 1)[0]!);
    }
  };

  for (const item of items) {
    if (!isProvisionalTaskId(item.attrs?.taskId)) {
      claim(item, (task) => task.taskId === item.attrs?.taskId);
    }
  }
  for (const item of items) {
    if (isProvisionalTaskId(item.attrs?.taskId)) {
      const text = getTaskItemTextContent(item);
      claim(item, (task) => task.textPreview === text);
    }
  }

  // Task ids are row ids shared by every note, so a placeholder has to carry
  // its note's id or two notes would overwrite each other's rows.
  const prefix = `auto-task:${args.source.id}:`;
  const usedIds = new Set<string>();
  for (const item of items) {
    const saved = matches.get(item)?.taskId;
    const taskId = saved ?? item.attrs?.taskId;
    if (!isProvisionalTaskId(taskId) || saved?.startsWith(prefix)) {
      usedIds.add(taskId as string);
    }
  }

  let counter = 0;
  const nextScopedId = () => {
    while (usedIds.has(`${prefix}${counter}`)) counter++;
    const taskId = `${prefix}${counter}`;
    usedIds.add(taskId);
    return taskId;
  };

  const rebuild = (node: JSONContent): JSONContent => {
    const children = node.content?.map(rebuild);
    const contentChanged = !!children?.some(
      (child, index) => child !== node.content![index],
    );
    const next = contentChanged ? { ...node, content: children } : node;

    if (node.type !== "taskItem") {
      return next;
    }

    const match = matches.get(node);
    let taskId = match?.taskId ?? node.attrs?.taskId;
    if (isProvisionalTaskId(taskId)) {
      // An id saved for this note is kept so its due date stays attached.
      taskId = match?.taskId.startsWith(prefix) ? match.taskId : nextScopedId();
    }

    const statusChanged =
      !!match &&
      match.status !==
        normalizeTaskStatus(node.attrs?.status, node.attrs?.checked);
    if (taskId === node.attrs?.taskId && !statusChanged) {
      return next;
    }

    return {
      ...next,
      attrs: {
        ...node.attrs,
        ...(statusChanged ? createTaskStatusAttrs(match.status) : {}),
        taskId,
      },
    };
  };

  return rebuild(args.content);
}

function isProvisionalTaskId(taskId: unknown) {
  return typeof taskId !== "string" || !taskId || /^auto-task[-:]/.test(taskId);
}

export function moveOpenTasksBetweenContents(args: {
  previousContent: JSONContent;
  currentContent: JSONContent;
  previousTasks: TaskRecord[];
  currentTasks: TaskRecord[];
  currentSource: TaskSource;
}): {
  previousContent: JSONContent;
  currentContent: JSONContent;
  previousTasks: TaskRecord[];
  currentTasks: TaskRecord[];
  movedTasks: TaskRecord[];
} | null {
  const currentTaskIds = new Set(args.currentTasks.map((task) => task.taskId));
  const tasksToMove = args.previousTasks.filter(
    (task) => !isTaskDone(task.status) && !currentTaskIds.has(task.taskId),
  );

  if (tasksToMove.length === 0) {
    return null;
  }

  const movedTaskIds = new Set(tasksToMove.map((task) => task.taskId));
  const movedTasks = tasksToMove.map((task, index) => ({
    ...task,
    sourceId: args.currentSource.id,
    sourceType: args.currentSource.type,
    sourceOrder: args.currentTasks.length + index,
  }));

  return {
    previousContent: removeTaskItems(args.previousContent, movedTaskIds),
    currentContent: appendTaskItems(
      args.currentContent,
      movedTasks.map((task) => createTaskItemNode(task)),
    ),
    previousTasks: args.previousTasks.filter(
      (task) => !movedTaskIds.has(task.taskId),
    ),
    currentTasks: [...args.currentTasks, ...movedTasks],
    movedTasks,
  };
}

function removeTaskItems(content: JSONContent, taskIds: ReadonlySet<string>) {
  const nextContent = removeTaskNodes(content, taskIds);
  if (nextContent) {
    return nextContent;
  }

  return { type: "doc", content: [{ type: "paragraph" }] };
}

function removeTaskNodes(
  node: JSONContent,
  taskIds: ReadonlySet<string>,
): JSONContent | null {
  if (node.type === "taskItem") {
    const taskId = node.attrs?.taskId;
    if (typeof taskId === "string" && taskIds.has(taskId)) {
      return null;
    }

    return node;
  }

  if (!node.content?.length) {
    return node;
  }

  const nextContent = node.content
    .map((child) => removeTaskNodes(child, taskIds))
    .filter((child): child is JSONContent => child !== null);
  const changed = nextContent.some(
    (child, index) => child !== node.content?.[index],
  );

  if (node.type === "taskList" && nextContent.length === 0) {
    return null;
  }

  if (!changed && nextContent.length === node.content.length) {
    return node;
  }

  return {
    ...node,
    content: nextContent,
  };
}

function normalizeNode(
  node: JSONContent,
  seenTaskIds: Set<string>,
  seenTaskItemIds: Set<string>,
  autoCounter: { current: number },
): {
  node: JSONContent;
  changed: boolean;
} {
  let changed = false;
  let nextAttrs = node.attrs;
  let nextContent = node.content;

  if (node.type === "taskItem") {
    let nextTaskId =
      typeof node.attrs?.taskId === "string" && node.attrs.taskId.trim()
        ? node.attrs.taskId
        : "";
    let nextTaskItemId =
      typeof node.attrs?.taskItemId === "string" && node.attrs.taskItemId.trim()
        ? node.attrs.taskItemId
        : "";

    // Deterministic, not random: this hydration path re-runs on every
    // read of the same persisted content (it feeds the editor's
    // initial doc, not a dispatched transaction), so it must be
    // idempotent. crypto.randomUUID() here would mint a new id on
    // every call, making the resync-on-content-change effect in
    // note/index.tsx see "different" content forever and loop until
    // React's update-depth guard trips. Real, permanently-persisted
    // random ids still get assigned by taskIdentityPlugin once a
    // genuine transaction touches the document.
    while (!nextTaskId || seenTaskIds.has(nextTaskId)) {
      nextTaskId = `auto-task-${autoCounter.current++}`;
    }

    while (!nextTaskItemId || seenTaskItemIds.has(nextTaskItemId)) {
      nextTaskItemId = `auto-task-item-${autoCounter.current++}`;
    }

    seenTaskIds.add(nextTaskId);
    seenTaskItemIds.add(nextTaskItemId);

    if (
      node.attrs?.taskId !== nextTaskId ||
      node.attrs?.taskItemId !== nextTaskItemId
    ) {
      nextAttrs = {
        ...(node.attrs ?? {}),
        taskId: nextTaskId,
        taskItemId: nextTaskItemId,
      };
      changed = true;
    }
  }

  if (node.content?.length) {
    const normalizedChildren = node.content.map((child) =>
      normalizeNode(child, seenTaskIds, seenTaskItemIds, autoCounter),
    );
    if (normalizedChildren.some((child) => child.changed)) {
      nextContent = normalizedChildren.map((child) => child.node);
      changed = true;
    }
  }

  if (!changed) {
    return { node, changed: false };
  }

  return {
    node: {
      ...node,
      ...(nextAttrs ? { attrs: nextAttrs } : {}),
      ...(nextContent ? { content: nextContent } : {}),
    },
    changed: true,
  };
}

function walkContent(
  node: JSONContent | undefined,
  visit: (node: JSONContent) => void,
) {
  if (!node) {
    return;
  }

  visit(node);

  for (const child of node.content ?? []) {
    walkContent(child, visit);
  }
}

function getNodeTextContent(node: JSONContent | undefined): string {
  if (!node) {
    return "";
  }

  if (typeof node.text === "string") {
    return node.text;
  }

  return (node.content ?? [])
    .map((child) => getNodeTextContent(child))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTaskItemTextContent(node: JSONContent): string {
  const paragraph = node.content?.find((child) => child.type === "paragraph");
  return getNodeTextContent(paragraph);
}

function appendTaskItems(
  content: JSONContent,
  taskItems: JSONContent[],
): JSONContent {
  const nextContent = [...(content.content ?? [])];
  const lastIndex = nextContent.length - 1;
  const lastNode = nextContent[lastIndex];

  if (lastNode?.type === "taskList") {
    nextContent[lastIndex] = {
      ...lastNode,
      content: [...(lastNode.content ?? []), ...taskItems],
    };
  } else {
    nextContent.push({
      type: "taskList",
      content: taskItems,
    });
  }

  return {
    ...content,
    content: nextContent,
  };
}

function cloneContentArray(content: JSONContent[] | undefined): JSONContent[] {
  return (
    content?.map((node) => structuredClone(node)) ?? [{ type: "paragraph" }]
  );
}
