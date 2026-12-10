import type { Lane } from "./lanes";

/** A named inbox filter: account, lane, unread only and search text. */
export type SavedView = {
  id: string;
  name: string;
  account: string;
  lane: Lane;
  unreadOnly: boolean;
  query: string;
};

export type ViewFilter = Omit<SavedView, "id" | "name">;

const STORAGE_KEY = "notiz-mail-views";
const MAX_VIEWS = 12;

export function loadViews(): SavedView[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as SavedView[]) : [];
  } catch {
    return [];
  }
}

export function saveViews(views: SavedView[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(views));
  } catch {
    // Views then last until restart.
  }
}

export function sameFilter(view: ViewFilter, current: ViewFilter): boolean {
  return (
    view.account === current.account &&
    view.lane === current.lane &&
    view.unreadOnly === current.unreadOnly &&
    view.query.trim().toLowerCase() === current.query.trim().toLowerCase()
  );
}

/** Adds a view, replacing one with the same name, newest last, capped. */
export function addView(
  views: SavedView[],
  view: SavedView,
): SavedView[] {
  const name = view.name.trim();
  if (!name) return views;
  const rest = views.filter(
    (existing) => existing.name.toLowerCase() !== name.toLowerCase(),
  );
  return [...rest, { ...view, name }].slice(-MAX_VIEWS);
}

/** A name to suggest from the filter, such as "Unread · invoice". */
export function suggestViewName(
  filter: ViewFilter,
  accountLabel: string | undefined,
): string {
  const parts: string[] = [];
  if (filter.query.trim()) parts.push(filter.query.trim());
  if (filter.unreadOnly) parts.push("Unread");
  if (filter.lane !== "signal") {
    parts.push(filter.lane === "noise" ? "Noise" : "Snoozed");
  }
  if (filter.account !== "all" && accountLabel) parts.push(accountLabel);
  return parts.join(" · ").slice(0, 40) || "My view";
}
