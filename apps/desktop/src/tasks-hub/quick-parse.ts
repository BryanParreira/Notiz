import type { TaskPriority } from "./model";

import { parseMentionDate } from "~/editor-bridge/mention-dates";

export type QuickTask = {
  text: string;
  /** yyyy-MM-dd */
  due: string | null;
  priority: TaskPriority;
};

const PRIORITY_WORDS: Record<string, Exclude<TaskPriority, "">> = {
  "!urgent": "urgent",
  "!1": "urgent",
  "!high": "high",
  "!2": "high",
  "!medium": "medium",
  "!med": "medium",
  "!3": "medium",
  "!low": "low",
  "!4": "low",
};

const WEEKDAY =
  "(?:mon|monday|tue|tues|tuesday|wed|weds|wednesday|thu|thur|thurs|thursday|fri|friday|sat|saturday|sun|sunday)";
// Whole words only: "go to" must not read as "today".
const DATE_WORDS = new RegExp(
  `^(?:today|tonight|tomorrow|tmr|tmrw|(?:next )?${WEEKDAY}|in \\d{1,3} (?:day|days|week|weeks))$`,
);
const ALIASES: Record<string, string> = {
  tonight: "today",
  tmr: "tomorrow",
  tmrw: "tomorrow",
};

function readDate(words: string[], now: Date): string | null {
  const phrase = words.join(" ").toLowerCase().replace(/,/g, "");
  const looksLikeDate =
    DATE_WORDS.test(phrase) ||
    // Written dates: "dec 12", "12/24", "2026-12-24". They need a digit.
    (/\d/.test(phrase) && /[a-z/-]/.test(phrase));
  if (!looksLikeDate) return null;
  return parseMentionDate(ALIASES[phrase] ?? phrase, now)?.key ?? null;
}

/**
 * Reads a quick-add line: "Send invoice fri !high" is a task due Friday with
 * high priority. A date is read from the last one to three words, optionally
 * after "on", "by" or "due".
 */
export function parseQuickTask(input: string, now = new Date()): QuickTask {
  let priority: TaskPriority = "";
  const words = input
    .trim()
    .split(/\s+/)
    .filter((word) => {
      const match = PRIORITY_WORDS[word.toLowerCase()];
      if (match && !priority) {
        priority = match;
        return false;
      }
      return word.length > 0;
    });

  let due: string | null = null;
  for (let size = Math.min(3, words.length - 1); size >= 1; size--) {
    const found = readDate(words.slice(words.length - size), now);
    if (found) {
      due = found;
      words.splice(words.length - size, size);
      const last = words[words.length - 1]?.toLowerCase();
      if (
        words.length > 1 &&
        (last === "on" || last === "by" || last === "due")
      ) {
        words.pop();
      }
      break;
    }
  }

  return { text: words.join(" "), due, priority };
}
