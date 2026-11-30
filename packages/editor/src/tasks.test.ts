import { describe, expect, it } from "vitest";

import type { JSONContent } from "./note";
import { createInMemoryTaskStorage } from "./task-storage";
import {
  createStableTaskNormalizer,
  createTaskItemNode,
  extractTasksFromContent,
  getNextTaskStatus,
  hydrateTaskContent,
  moveOpenTasksBetweenContents,
  normalizeTaskContent,
  type TaskRecord,
} from "./tasks";

describe("task content", () => {
  it("keeps generated task ids still for identical content", () => {
    const normalize = createStableTaskNormalizer();
    const content = () => ({
      type: "doc",
      content: [
        {
          type: "taskList",
          content: [{ type: "taskItem", content: [{ type: "paragraph" }] }],
        },
      ],
    });

    const first = normalize(content());

    expect(normalize(content())).toEqual(first);
    expect(JSON.stringify(first)).toContain("taskId");
  });

  it("toggles task status through the simple checked state", () => {
    expect(getNextTaskStatus("todo")).toBe("done");
    expect(getNextTaskStatus("in_progress")).toBe("done");
    expect(getNextTaskStatus("done")).toBe("todo");
  });

  it("assigns unique task ids and task item ids to missing and duplicated task items", () => {
    const content = normalizeTaskContent({
      type: "doc",
      content: [
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false, taskId: "duplicate-task" },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "First task" }],
                },
              ],
            },
            {
              type: "taskItem",
              attrs: { checked: true, taskId: "duplicate-task" },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Second task" }],
                },
              ],
            },
            {
              type: "taskItem",
              attrs: { checked: false },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Third task" }],
                },
              ],
            },
          ],
        },
      ],
    });

    const taskItems =
      content?.content?.[0]?.content?.filter(
        (node) => node.type === "taskItem",
      ) ?? [];
    const taskIds = taskItems.map((node) => node.attrs?.taskId);
    const taskItemIds = taskItems.map((node) => node.attrs?.taskItemId);

    expect(taskIds).toHaveLength(3);
    expect(taskIds[0]).toBe("duplicate-task");
    expect(taskIds[1]).toEqual(expect.any(String));
    expect(taskIds[2]).toEqual(expect.any(String));
    expect(new Set(taskIds).size).toBe(3);
    expect(taskItemIds).toHaveLength(3);
    expect(taskItemIds[0]).toEqual(expect.any(String));
    expect(taskItemIds[1]).toEqual(expect.any(String));
    expect(taskItemIds[2]).toEqual(expect.any(String));
    expect(new Set(taskItemIds).size).toBe(3);
  });

  it("extracts canonical task rows with full body content", () => {
    const source = { type: "daily_note", id: "2026-04-06" };
    const content = normalizeTaskContent({
      type: "doc",
      content: [
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { checked: false, taskId: "task-1" },
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Parent task" },
                    { type: "hardBreak" },
                    {
                      type: "text",
                      marks: [{ type: "bold" }],
                      text: "still here",
                    },
                  ],
                },
                {
                  type: "blockquote",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Nested detail" }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    const tasks = extractTasksFromContent(content!, source);

    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      taskId: "task-1",
      sourceId: source.id,
      sourceType: source.type,
      sourceOrder: 0,
      status: "todo",
      textPreview: "Parent task still here",
    });
    expect(createTaskItemNode(tasks[0]!)).toMatchObject({
      type: "taskItem",
      attrs: {
        checked: false,
        taskId: "task-1",
        taskItemId: expect.any(String),
      },
      content: tasks[0]?.body,
    });
  });

  it("preserves in-progress status when extracting and rebuilding tasks", () => {
    const source = { type: "daily_note", id: "2026-04-06" };
    const content = normalizeTaskContent({
      type: "doc",
      content: [
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: {
                status: "in_progress",
                checked: false,
                taskId: "task-2",
              },
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Working on it" }],
                },
              ],
            },
          ],
        },
      ],
    });

    const [task] = extractTasksFromContent(content!, source);

    expect(task).toMatchObject({
      taskId: "task-2",
      status: "in_progress",
      textPreview: "Working on it",
    });
    expect(createTaskItemNode(task!)).toMatchObject({
      type: "taskItem",
      attrs: {
        status: "in_progress",
        checked: false,
        taskId: "task-2",
        taskItemId: expect.any(String),
      },
    });
  });

  describe("hydration", () => {
    const source = { type: "session_raw_note", id: "note-1" };
    const item = (text: string, ...children: JSONContent[]): JSONContent => ({
      type: "taskItem",
      attrs: { checked: false },
      content: [
        { type: "paragraph", content: [{ type: "text", text }] },
        ...children,
      ],
    });
    const list = (...items: JSONContent[]): JSONContent => ({
      type: "taskList",
      content: items,
    });
    const doc = (...content: JSONContent[]) =>
      normalizeTaskContent({ type: "doc", content })!;
    // What reopening the app does: saved Markdown carries no task ids.
    const reopen = (content: JSONContent, sourceTasks: TaskRecord[]) =>
      hydrateTaskContent({ content, source, sourceTasks });
    const ids = (content: JSONContent) =>
      extractTasksFromContent(content, source).map((task) => task.taskId);

    it("never adds tasks that the note does not have", () => {
      const content = doc(list(item("One"), item("Two")));
      const saved = extractTasksFromContent(content, source).map(
        (task, index) => ({ ...task, taskId: `saved-${index}` }),
      );
      const stale = saved.map((task, index) => ({
        ...task,
        taskId: `stale-${index}`,
        sourceOrder: saved.length + index,
      }));

      const hydrated = reopen(content, [...saved, ...stale]);

      expect(ids(hydrated)).toEqual(["saved-0", "saved-1"]);
    });

    it("stays the same size over repeated restarts", () => {
      const content = () =>
        doc(list(item("One", list(item("Sub"))), item("Two")));
      let saved: TaskRecord[] = [];

      for (let restart = 0; restart < 3; restart++) {
        saved = extractTasksFromContent(reopen(content(), saved), source);
      }

      expect(saved.map((task) => task.textPreview)).toEqual([
        "One",
        "Sub",
        "Two",
      ]);
    });

    it("restores status by text after items are reordered", () => {
      const saved = extractTasksFromContent(
        reopen(doc(list(item("One"), item("Two"))), []),
        source,
      );
      saved[1] = { ...saved[1]!, status: "done" };

      const hydrated = reopen(doc(list(item("Two"), item("One"))), saved);

      expect(extractTasksFromContent(hydrated, source)).toMatchObject([
        { textPreview: "Two", status: "done", taskId: saved[1]!.taskId },
        { textPreview: "One", status: "todo", taskId: saved[0]!.taskId },
      ]);
    });

    it("never reuses a saved id for a newly added item", () => {
      const saved = extractTasksFromContent(
        reopen(doc(list(item("One"))), []),
        source,
      );

      const hydrated = reopen(doc(list(item("New"), item("One"))), saved);

      expect(new Set(ids(hydrated)).size).toBe(2);
      expect(ids(hydrated)[1]).toBe(saved[0]!.taskId);
    });

    it("gives different notes different task ids", () => {
      const content = doc(list(item("Same")));
      const other = hydrateTaskContent({
        content,
        source: { ...source, id: "note-2" },
        sourceTasks: [],
      });

      expect(ids(reopen(content, []))).not.toEqual(ids(other));
    });

    it("keeps text and subtasks from the note over saved copies", () => {
      const content = doc(list(item("Parent", list(item("Child")))));
      const saved = extractTasksFromContent(reopen(content, []), source);
      saved[0] = { ...saved[0]!, status: "done", body: [] };

      const hydrated = reopen(content, saved);

      expect(extractTasksFromContent(hydrated, source)).toMatchObject([
        { textPreview: "Parent", status: "done" },
        { textPreview: "Child", status: "todo" },
      ]);
    });
  });

  it("moves unfinished daily tasks forward with the same task id and body", () => {
    const previousSource = { type: "daily_note", id: "2026-04-05" };
    const currentSource = { type: "daily_note", id: "2026-04-06" };
    const previousTasks = [
      {
        taskId: "task-1",
        sourceId: previousSource.id,
        sourceType: previousSource.type,
        sourceOrder: 0,
        status: "todo" as const,
        textPreview: "Carry me",
        dueDate: "2026-04-10",
        body: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Carry me" }],
          },
          {
            type: "blockquote",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Keep structure" }],
              },
            ],
          },
        ],
      },
      {
        taskId: "task-2",
        sourceId: previousSource.id,
        sourceType: previousSource.type,
        sourceOrder: 1,
        status: "done" as const,
        textPreview: "Done task",
        body: [{ type: "paragraph" }],
      },
    ];

    const result = moveOpenTasksBetweenContents({
      previousContent: {
        type: "doc",
        content: [
          {
            type: "taskList",
            content: previousTasks.map((task) => createTaskItemNode(task)),
          },
        ],
      },
      currentContent: {
        type: "doc",
        content: [{ type: "paragraph" }],
      },
      previousTasks,
      currentTasks: [],
      currentSource,
    });

    expect(result).not.toBeNull();
    expect(result?.movedTasks).toHaveLength(1);
    expect(result?.movedTasks[0]).toMatchObject({
      taskId: "task-1",
      sourceId: currentSource.id,
      sourceType: currentSource.type,
      sourceOrder: 0,
      dueDate: "2026-04-10",
      body: previousTasks[0]?.body,
    });
    expect(result?.previousContent).toMatchObject({
      type: "doc",
      content: [
        {
          type: "taskList",
          content: [
            {
              type: "taskItem",
              attrs: { taskId: "task-2" },
            },
          ],
        },
      ],
    });
    expect(result?.currentContent.content?.[1]).toMatchObject({
      type: "taskList",
      content: [
        {
          type: "taskItem",
          attrs: { taskId: "task-1", checked: false },
        },
      ],
    });
  });
});

describe("in-memory task storage", () => {
  it("reconciles tasks per source without duplicating other sources", () => {
    const storage = createInMemoryTaskStorage();

    const dailySource = { type: "daily_note", id: "2026-04-06" };
    const enhancedSource = { type: "enhanced_note", id: "enhanced-1" };

    storage.upsertTasksForSource(dailySource, [
      {
        taskId: "task-1",
        sourceId: dailySource.id,
        sourceType: dailySource.type,
        sourceOrder: 0,
        status: "todo",
        textPreview: "Daily task",
        body: [{ type: "paragraph" }],
      },
    ]);
    storage.upsertTasksForSource(enhancedSource, [
      {
        taskId: "task-2",
        sourceId: enhancedSource.id,
        sourceType: enhancedSource.type,
        sourceOrder: 0,
        status: "todo",
        textPreview: "Enhanced task",
        body: [{ type: "paragraph" }],
      },
    ]);
    storage.upsertTasksForSource(dailySource, [
      {
        taskId: "task-1",
        sourceId: dailySource.id,
        sourceType: dailySource.type,
        sourceOrder: 0,
        status: "done",
        textPreview: "Daily task updated",
        body: [{ type: "paragraph" }],
        dueDate: "2026-04-12",
      },
    ]);

    expect(storage.getTasksForSource(dailySource)).toMatchObject([
      {
        taskId: "task-1",
        status: "done",
        textPreview: "Daily task updated",
        dueDate: "2026-04-12",
      },
    ]);
    expect(storage.getTasksForSource(enhancedSource)).toMatchObject([
      {
        taskId: "task-2",
        status: "todo",
      },
    ]);
  });

  it("moves tasks to a new source with updated source order", () => {
    const storage = createInMemoryTaskStorage();
    const previousSource = { type: "daily_note", id: "2026-04-05" };
    const currentSource = { type: "daily_note", id: "2026-04-06" };

    storage.upsertTasksForSource(previousSource, [
      {
        taskId: "task-1",
        sourceId: previousSource.id,
        sourceType: previousSource.type,
        sourceOrder: 0,
        status: "todo",
        textPreview: "Carry me",
        body: [{ type: "paragraph" }],
      },
    ]);

    storage.moveTasksToSource(["task-1"], currentSource, 3);

    expect(storage.getTask("task-1")).toMatchObject({
      sourceId: currentSource.id,
      sourceType: currentSource.type,
      sourceOrder: 3,
    });
    expect(storage.getTasksForSource(previousSource)).toHaveLength(0);
    expect(storage.getTasksForSource(currentSource)).toMatchObject([
      {
        taskId: "task-1",
        sourceOrder: 3,
      },
    ]);
  });
});
