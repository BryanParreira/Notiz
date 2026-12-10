import { create } from "zustand";

/**
 * Local automations: small "when this happens to a note, do that" rules.
 * They run on this device only, never on a schedule and never over a network.
 */

export type Trigger =
  | { kind: "tag_added"; tag: string }
  | { kind: "title_contains"; text: string }
  | { kind: "all_tasks_done" };

export type Action =
  | { kind: "move_to_folder"; folder: string }
  | { kind: "add_tag"; tag: string };

export type Rule = {
  id: string;
  enabled: boolean;
  trigger: Trigger;
  action: Action;
};

export type NoteEvent =
  | { kind: "tag_added"; sessionId: string; tag: string }
  | {
      kind: "title_changed";
      sessionId: string;
      title: string;
      previous: string;
    }
  | { kind: "all_tasks_done"; sessionId: string };

function titleMatches(title: string, text: string) {
  const needle = text.trim().toLowerCase();
  return needle.length > 0 && title.toLowerCase().includes(needle);
}

/** The rules an event sets off. Titles only fire when they start to match. */
export function rulesForEvent(rules: Rule[], event: NoteEvent): Rule[] {
  return rules.filter((rule) => {
    if (!rule.enabled || !isRuleComplete(rule)) return false;
    const trigger = rule.trigger;
    switch (event.kind) {
      case "tag_added":
        return (
          trigger.kind === "tag_added" &&
          trigger.tag
            .trim()
            .replace(/^#/, "")
            .replace(/\s+/g, "-")
            .toLowerCase() === event.tag.toLowerCase()
        );
      case "title_changed":
        return (
          trigger.kind === "title_contains" &&
          titleMatches(event.title, trigger.text) &&
          !titleMatches(event.previous, trigger.text)
        );
      case "all_tasks_done":
        return trigger.kind === "all_tasks_done";
    }
  });
}

/** A rule is complete when its trigger and action have the values they need. */
export function isRuleComplete(rule: Rule): boolean {
  const triggerOk =
    rule.trigger.kind === "tag_added"
      ? rule.trigger.tag.trim().length > 0
      : rule.trigger.kind === "title_contains"
        ? rule.trigger.text.trim().length > 0
        : true;
  const actionOk =
    rule.action.kind === "move_to_folder"
      ? rule.action.folder.length > 0
      : rule.action.tag.trim().length > 0;
  return triggerOk && actionOk;
}

const STORAGE_KEY = "notiz-automations";

function load(): Rule[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as Rule[]) : [];
  } catch {
    return [];
  }
}

function save(rules: Rule[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Storage can be full or blocked; rules then last until restart.
  }
}

type AutomationState = {
  rules: Rule[];
  addRule: (rule: Rule) => void;
  updateRule: (id: string, rule: Partial<Omit<Rule, "id">>) => void;
  removeRule: (id: string) => void;
};

export const useAutomations = create<AutomationState>((set, get) => ({
  rules: load(),
  addRule: (rule) => {
    const rules = [...get().rules, rule];
    set({ rules });
    save(rules);
  },
  updateRule: (id, patch) => {
    const rules = get().rules.map((rule) =>
      rule.id === id ? { ...rule, ...patch } : rule,
    );
    set({ rules });
    save(rules);
  },
  removeRule: (id) => {
    const rules = get().rules.filter((rule) => rule.id !== id);
    set({ rules });
    save(rules);
  },
}));
