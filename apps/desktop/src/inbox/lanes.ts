import { addDays, addHours, setHours, startOfDay, startOfHour } from "date-fns";

export type Lane = "signal" | "noise" | "snoozed";
export type SenderLane = Exclude<Lane, "snoozed">;

// Senders that are almost always automated: receipts, newsletters, alerts.
const NOISE_LOCAL_PARTS =
  /^(no-?reply|do-?not-?reply|donotreply|notifications?|notify|alerts?|news(letter)?s?|marketing|promo(tions)?|updates?|digest|mailer(-daemon)?|bounces?|billing|receipts?|orders?|shipping|surveys?|offers?|deals?)([+._-].*)?$/i;
const NOISE_DOMAINS =
  /(^|\.)(mailchimp|mcsv|sendgrid|mailgun|amazonses|hubspot(email)?|substack|beehiiv|convertkit|klaviyo|constantcontact|campaign-archive|e\.|em\.|email\.|mail\.|news\.|info\.|marketing\.)/i;

export function senderKey(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Splits mail into Signal (people) and Noise (automated mail). Your own
 * choice for a sender wins, then people in your contacts, then the guess.
 */
export function classifySender(
  email: string,
  {
    overrides,
    knownEmails,
  }: {
    overrides: Record<string, SenderLane>;
    knownEmails: Set<string>;
  },
): SenderLane {
  const key = senderKey(email);
  const override = overrides[key];
  if (override) return override;
  if (knownEmails.has(key)) return "signal";
  const at = key.lastIndexOf("@");
  if (at === -1) return "signal";
  const local = key.slice(0, at);
  const domain = key.slice(at + 1);
  if (NOISE_LOCAL_PARTS.test(local)) return "noise";
  if (NOISE_DOMAINS.test(domain)) return "noise";
  return "signal";
}

export type SnoozeChoice = "later_today" | "tomorrow" | "next_week";

/** Later today is three hours out; the others are 8 AM on that day. */
export function snoozeUntil(choice: SnoozeChoice, now: Date): Date {
  switch (choice) {
    case "later_today":
      return startOfHour(addHours(now, 3));
    case "tomorrow":
      return setHours(startOfDay(addDays(now, 1)), 8);
    case "next_week": {
      const daysToMonday = ((8 - now.getDay()) % 7) || 7;
      return setHours(startOfDay(addDays(now, daysToMonday)), 8);
    }
  }
}

export function isSnoozed(
  key: string,
  snoozes: Record<string, string>,
  now: Date,
): boolean {
  const until = snoozes[key];
  return Boolean(until) && Date.parse(until) > now.getTime();
}

/** Drops snoozes that have ended, so storage doesn't grow forever. */
export function pruneSnoozes(
  snoozes: Record<string, string>,
  now: Date,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, until] of Object.entries(snoozes)) {
    if (Date.parse(until) > now.getTime()) next[key] = until;
  }
  return next;
}

const OVERRIDES_KEY = "notiz-mail-sender-lanes";
const SNOOZE_KEY = "notiz-mail-snoozed";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Full or blocked storage only loses the preference.
  }
}

export const loadSenderOverrides = () =>
  readJson<Record<string, SenderLane>>(OVERRIDES_KEY, {});
export const saveSenderOverrides = (value: Record<string, SenderLane>) =>
  writeJson(OVERRIDES_KEY, value);
export const loadSnoozes = () =>
  pruneSnoozes(readJson<Record<string, string>>(SNOOZE_KEY, {}), new Date());
export const saveSnoozes = (value: Record<string, string>) =>
  writeJson(SNOOZE_KEY, value);
