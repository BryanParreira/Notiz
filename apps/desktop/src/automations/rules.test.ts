import { describe, expect, it } from "vitest";

import { isRuleComplete, type Rule, rulesForEvent } from "./rules";

const rule = (partial: Partial<Rule> & Pick<Rule, "trigger">): Rule => ({
  id: Math.random().toString(36),
  enabled: true,
  action: { kind: "add_tag", tag: "x" },
  ...partial,
});

describe("rulesForEvent", () => {
  const byTag = rule({ trigger: { kind: "tag_added", tag: "Invoice" } });
  const byTitle = rule({ trigger: { kind: "title_contains", text: "1:1" } });
  const byTasks = rule({ trigger: { kind: "all_tasks_done" } });
  const off = rule({
    enabled: false,
    trigger: { kind: "tag_added", tag: "invoice" },
  });
  const rules = [byTag, byTitle, byTasks, off];

  it("matches tags without caring about case, and skips rules that are off", () => {
    expect(
      rulesForEvent(rules, {
        kind: "tag_added",
        sessionId: "s",
        tag: "invoice",
      }),
    ).toEqual([byTag]);
  });

  it("fires on a title only when it starts to match", () => {
    expect(
      rulesForEvent(rules, {
        kind: "title_changed",
        sessionId: "s",
        title: "1:1 with Ana",
        previous: "",
      }),
    ).toEqual([byTitle]);
    expect(
      rulesForEvent(rules, {
        kind: "title_changed",
        sessionId: "s",
        title: "1:1 with Ana!",
        previous: "1:1 with Ana",
      }),
    ).toEqual([]);
  });

  it("fires when every task is done", () => {
    expect(
      rulesForEvent(rules, { kind: "all_tasks_done", sessionId: "s" }),
    ).toEqual([byTasks]);
  });
});

describe("isRuleComplete", () => {
  it("needs a value on both sides", () => {
    expect(
      isRuleComplete(
        rule({
          trigger: { kind: "tag_added", tag: "" },
          action: { kind: "add_tag", tag: "a" },
        }),
      ),
    ).toBe(false);
    expect(
      isRuleComplete(
        rule({
          trigger: { kind: "all_tasks_done" },
          action: { kind: "move_to_folder", folder: "" },
        }),
      ),
    ).toBe(false);
    expect(
      isRuleComplete(
        rule({
          trigger: { kind: "all_tasks_done" },
          action: { kind: "move_to_folder", folder: "Done" },
        }),
      ),
    ).toBe(true);
  });
});
