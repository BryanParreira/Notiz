import { describe, expect, it } from "vitest";

import { parseMentionDate } from "./mention-dates";

const now = new Date(2026, 11, 10, 15); // Thursday, Dec 10 2026
const key = (q: string) => parseMentionDate(q, now)?.key ?? null;

describe("parseMentionDate", () => {
  it("knows relative words", () => {
    expect(key("today")).toBe("2026-12-10");
    expect(key("tom")).toBe("2026-12-11");
    expect(key("yesterday")).toBe("2026-12-09");
    expect(key("in 3 days")).toBe("2026-12-13");
    expect(key("in 2 weeks")).toBe("2026-12-24");
  });

  it("finds the coming weekday", () => {
    expect(key("fri")).toBe("2026-12-11");
    expect(key("monday")).toBe("2026-12-14");
    expect(key("next friday")).toBe("2026-12-18");
    expect(key("next monday")).toBe("2026-12-14");
  });

  it("reads written dates", () => {
    expect(key("dec 24")).toBe("2026-12-24");
    expect(key("24 december")).toBe("2026-12-24");
    expect(key("2027-01-05")).toBe("2027-01-05");
    expect(key("1/5/2027")).toBe("2027-01-05");
    expect(parseMentionDate("dec 24", now)?.label).toBe("Thu, Dec 24");
  });

  it("ignores everything else", () => {
    expect(key("ana")).toBeNull();
    expect(key("t")).toBeNull();
  });
});
