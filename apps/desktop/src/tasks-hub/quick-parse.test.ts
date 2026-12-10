import { describe, expect, it } from "vitest";

import { parseQuickTask } from "./quick-parse";

const now = new Date(2026, 11, 10, 9, 0); // Thursday, Dec 10

describe("parseQuickTask", () => {
  it("reads a trailing date and a priority", () => {
    expect(parseQuickTask("Send invoice fri !high", now)).toEqual({
      text: "Send invoice",
      due: "2026-12-11",
      priority: "high",
    });
  });

  it("reads relative and written dates", () => {
    expect(parseQuickTask("Call mom tomorrow", now).due).toBe("2026-12-11");
    expect(parseQuickTask("Review in 3 days", now).due).toBe("2026-12-13");
    expect(parseQuickTask("Renew passport by dec 20", now)).toMatchObject({
      text: "Renew passport",
      due: "2026-12-20",
    });
    expect(parseQuickTask("Plan trip next monday", now).due).toBe("2026-12-14");
    expect(parseQuickTask("Pay rent tmr", now).due).toBe("2026-12-11");
  });

  it("leaves ordinary words alone", () => {
    expect(parseQuickTask("Go to", now)).toEqual({
      text: "Go to",
      due: null,
      priority: "",
    });
    expect(parseQuickTask("Buy 2 apples", now).due).toBeNull();
    expect(parseQuickTask("Read about monkeys", now).due).toBeNull();
    expect(parseQuickTask("today", now)).toEqual({
      text: "today",
      due: null,
      priority: "",
    });
  });

  it("takes number priorities", () => {
    expect(parseQuickTask("!1 Fix the leak", now)).toMatchObject({
      text: "Fix the leak",
      priority: "urgent",
    });
  });
});
