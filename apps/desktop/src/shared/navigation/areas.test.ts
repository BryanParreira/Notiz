import { describe, expect, it } from "vitest";

import {
  ALL_AREAS,
  findAreaByGoKey,
  findAreaForTabType,
  goShortcutLabel,
} from "./areas";

describe("navigation areas", () => {
  it("gives every area a unique go key", () => {
    const keys = ALL_AREAS.map((area) => area.goKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("maps tab types to their area", () => {
    expect(findAreaForTabType("empty")?.id).toBe("home");
    expect(findAreaForTabType("sessions")?.id).toBe("notes");
    expect(findAreaForTabType("humans")?.id).toBe("contacts");
    expect(findAreaForTabType("settings")?.id).toBe("settings");
    expect(findAreaForTabType("tasks")?.id).toBe("tasks");
    expect(findAreaForTabType("onboarding")).toBeNull();
    expect(findAreaForTabType(null)).toBeNull();
  });

  it("finds areas by go key, ignoring case", () => {
    expect(findAreaByGoKey("I")?.id).toBe("inbox");
    expect(findAreaByGoKey("k")?.id).toBe("tasks");
    expect(findAreaByGoKey("z")).toBeNull();
  });

  it("labels shortcuts for tooltips", () => {
    const inbox = findAreaByGoKey("i");
    expect(inbox && goShortcutLabel(inbox)).toBe("G I");
  });
});
