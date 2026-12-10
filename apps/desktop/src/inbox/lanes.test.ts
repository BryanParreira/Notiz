import { describe, expect, it } from "vitest";

import { classifySender, isSnoozed, pruneSnoozes, snoozeUntil } from "./lanes";

const none = { overrides: {}, knownEmails: new Set<string>() };

describe("classifySender", () => {
  it("puts people in Signal and automated senders in Noise", () => {
    expect(classifySender("ana@acme.com", none)).toBe("signal");
    expect(classifySender("no-reply@github.com", none)).toBe("noise");
    expect(classifySender("Newsletter@site.io", none)).toBe("noise");
    expect(classifySender("hi@news.example.com", none)).toBe("noise");
    expect(classifySender("notifications+abc@x.com", none)).toBe("noise");
  });

  it("lets contacts and your own choice win", () => {
    expect(
      classifySender("info@friend.dev", {
        overrides: {},
        knownEmails: new Set(["info@friend.dev"]),
      }),
    ).toBe("signal");
    expect(
      classifySender("Ana@acme.com", {
        overrides: { "ana@acme.com": "noise" },
        knownEmails: new Set(["ana@acme.com"]),
      }),
    ).toBe("noise");
  });
});

describe("snooze", () => {
  const now = new Date(2026, 11, 10, 14, 25); // Thursday

  it("picks sensible wake-up times", () => {
    expect(snoozeUntil("later_today", now)).toEqual(new Date(2026, 11, 10, 17));
    expect(snoozeUntil("tomorrow", now)).toEqual(new Date(2026, 11, 11, 8));
    expect(snoozeUntil("next_week", now)).toEqual(new Date(2026, 11, 14, 8));
  });

  it("knows which snoozes are still running", () => {
    const snoozes = {
      a: new Date(2026, 11, 11).toISOString(),
      b: new Date(2026, 11, 9).toISOString(),
    };
    expect(isSnoozed("a", snoozes, now)).toBe(true);
    expect(isSnoozed("b", snoozes, now)).toBe(false);
    expect(isSnoozed("c", snoozes, now)).toBe(false);
    expect(Object.keys(pruneSnoozes(snoozes, now))).toEqual(["a"]);
  });
});
