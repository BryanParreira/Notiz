import { isValid, parse, startOfDay, subDays } from "date-fns";

/**
 * Search operators for the command menu, such as `tag:work in:clients
 * after:2026-11-01 is:open`. Anything that isn't a known operator stays as
 * plain text, so "re: invoice" still searches for those words.
 */

export type ResultType = "note" | "person" | "company";
export type NoteState = "open" | "done";

export type ParsedQuery = {
  text: string;
  tags: string[];
  folders: string[];
  types: ResultType[];
  states: NoteState[];
  /** Created before the start of this day. */
  before: Date | null;
  /** Created on or after the start of this day. */
  after: Date | null;
  hasOperators: boolean;
};

export const OPERATOR_HINTS = [
  "tag:",
  "in:",
  "type:",
  "is:open",
  "is:done",
  "before:",
  "after:",
] as const;

const TYPE_ALIASES: Record<string, ResultType> = {
  note: "note",
  notes: "note",
  person: "person",
  people: "person",
  contact: "person",
  company: "company",
  companies: "company",
  org: "company",
  organization: "company",
};

function tokenize(input: string): string[] {
  const tokens: string[] = [];
  const pattern = /(\S+?:"[^"]*"?|"[^"]*"?|\S+)/g;
  for (const match of input.matchAll(pattern)) tokens.push(match[0]);
  return tokens;
}

function unquote(value: string) {
  return value.replace(/^"/, "").replace(/"$/, "");
}

export function parseDateWord(value: string, now: Date): Date | null {
  const word = value.trim().toLowerCase();
  if (word === "today") return startOfDay(now);
  if (word === "yesterday") return startOfDay(subDays(now, 1));
  const relative = /^(\d{1,3})d$/.exec(word);
  if (relative) return startOfDay(subDays(now, Number(relative[1])));
  for (const pattern of ["yyyy-MM-dd", "yyyy-MM", "yyyy"]) {
    const date = parse(word, pattern, now);
    if (isValid(date) && word.length === pattern.length) {
      return startOfDay(date);
    }
  }
  return null;
}

export function parseQuery(input: string, now = new Date()): ParsedQuery {
  const result: ParsedQuery = {
    text: "",
    tags: [],
    folders: [],
    types: [],
    states: [],
    before: null,
    after: null,
    hasOperators: false,
  };
  const words: string[] = [];

  for (const token of tokenize(input)) {
    if (token.startsWith("#") && token.length > 1) {
      result.tags.push(token.slice(1).toLowerCase());
      result.hasOperators = true;
      continue;
    }
    const colon = token.indexOf(":");
    if (colon <= 0) {
      words.push(token);
      continue;
    }
    const key = token.slice(0, colon).toLowerCase();
    const value = unquote(token.slice(colon + 1)).trim();
    let used = false;
    if (value) {
      switch (key) {
        case "tag":
          result.tags.push(value.toLowerCase().replace(/\s+/g, "-"));
          used = true;
          break;
        case "in":
        case "folder":
          result.folders.push(value.toLowerCase());
          used = true;
          break;
        case "type": {
          const type = TYPE_ALIASES[value.toLowerCase()];
          if (type) {
            result.types.push(type);
            used = true;
          }
          break;
        }
        case "is":
        case "has": {
          const state = value.toLowerCase();
          if (state === "open" || state === "todo" || state === "tasks") {
            result.states.push("open");
            used = true;
          } else if (state === "done") {
            result.states.push("done");
            used = true;
          }
          break;
        }
        case "before":
        case "after": {
          const date = parseDateWord(value, now);
          if (date) {
            result[key] = date;
            used = true;
          }
          break;
        }
      }
    }
    if (used) result.hasOperators = true;
    else words.push(token);
  }

  result.text = words.join(" ").trim();
  return result;
}

export type NoteFacts = {
  createdAt: string | null;
  folderId: string;
  tags: string[];
  openTasks: number;
  doneTasks: number;
};

/** True when a note passes every operator (the free text is checked elsewhere). */
export function noteMatches(facts: NoteFacts, query: ParsedQuery): boolean {
  if (query.types.length > 0 && !query.types.includes("note")) return false;
  if (
    query.tags.length > 0 &&
    !query.tags.every((tag) => facts.tags.includes(tag))
  ) {
    return false;
  }
  if (query.folders.length > 0) {
    const folder = facts.folderId.toLowerCase();
    if (!query.folders.some((name) => folder.includes(name))) return false;
  }
  if (query.states.includes("open") && facts.openTasks === 0) return false;
  if (
    query.states.includes("done") &&
    (facts.doneTasks === 0 || facts.openTasks > 0)
  ) {
    return false;
  }
  if (query.before || query.after) {
    const created = facts.createdAt ? Date.parse(facts.createdAt) : NaN;
    if (Number.isNaN(created)) return false;
    if (query.before && created >= query.before.getTime()) return false;
    if (query.after && created < query.after.getTime()) return false;
  }
  return true;
}

/** People and companies only pass when no note-only operator is used. */
export function contactMatches(
  type: "person" | "company",
  query: ParsedQuery,
): boolean {
  if (query.types.length > 0 && !query.types.includes(type)) return false;
  return (
    query.tags.length === 0 &&
    query.folders.length === 0 &&
    query.states.length === 0 &&
    !query.before &&
    !query.after
  );
}
