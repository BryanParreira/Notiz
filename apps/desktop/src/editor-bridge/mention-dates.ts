import {
  addDays,
  format,
  isValid,
  nextDay,
  parse,
  startOfDay,
  type Day,
} from "date-fns";

export type DateSuggestion = { key: string; label: string };

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

const FORMATS = [
  "yyyy-MM-dd",
  "MMM d",
  "MMMM d",
  "d MMM",
  "d MMMM",
  "MMM d yyyy",
  "MMMM d yyyy",
  "M/d",
  "M/d/yyyy",
];

function suggestion(date: Date, now: Date): DateSuggestion {
  const sameYear = date.getFullYear() === now.getFullYear();
  return {
    key: format(date, "yyyy-MM-dd"),
    label: format(date, sameYear ? "EEE, MMM d" : "EEE, MMM d, yyyy"),
  };
}

/**
 * Reads a date from what follows "@": today, tomorrow, yesterday, a weekday
 * ("fri", "next monday"), "in 3 days", or a written date ("dec 12", 2026-12-12).
 */
export function parseMentionDate(
  query: string,
  now = new Date(),
): DateSuggestion | null {
  const text = query
    .trim()
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/\s+/g, " ");
  if (text.length < 2) return null;
  const today = startOfDay(now);

  if ("today".startsWith(text)) return suggestion(today, now);
  if ("tomorrow".startsWith(text) && text.length >= 3) {
    return suggestion(addDays(today, 1), now);
  }
  if ("yesterday".startsWith(text) && text.length >= 3) {
    return suggestion(addDays(today, -1), now);
  }

  const relative = /^in (\d{1,3}) (day|days|week|weeks)$/.exec(text);
  if (relative) {
    const amount =
      Number(relative[1]) * (relative[2].startsWith("week") ? 7 : 1);
    return suggestion(addDays(today, amount), now);
  }

  const weekday = /^(next )?([a-z]{3,9})$/.exec(text);
  if (weekday) {
    const index = WEEKDAYS.findIndex((day) => day.startsWith(weekday[2]));
    if (index !== -1) {
      let date = nextDay(today, index as Day);
      if (weekday[1] && date.getTime() - today.getTime() < 7 * 86_400_000) {
        // "next monday" skips the coming one when it is this week.
        date = index > today.getDay() ? addDays(date, 7) : date;
      }
      return suggestion(date, now);
    }
  }

  for (const pattern of FORMATS) {
    const date = parse(text, pattern, today);
    if (isValid(date)) return suggestion(date, now);
  }
  return null;
}
