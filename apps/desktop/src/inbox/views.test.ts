import { describe, expect, it } from "vitest";

import { addView, sameFilter, type SavedView, suggestViewName } from "./views";

const view = (name: string, query = ""): SavedView => ({
  id: name,
  name,
  account: "all",
  lane: "signal",
  unreadOnly: false,
  query,
});

describe("saved inbox views", () => {
  it("replaces a view with the same name and skips empty names", () => {
    const views = addView([view("Invoices", "a")], view("invoices ", "b"));
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ name: "invoices", query: "b" });
    expect(addView(views, view("  "))).toBe(views);
  });

  it("compares filters ignoring case and spaces in the search", () => {
    expect(sameFilter(view("a", "Invoice "), view("b", "invoice"))).toBe(true);
    expect(
      sameFilter(view("a"), { ...view("b"), unreadOnly: true }),
    ).toBe(false);
  });

  it("suggests a readable name", () => {
    expect(
      suggestViewName(
        { account: "acc", lane: "noise", unreadOnly: true, query: "receipt" },
        "Work",
      ),
    ).toBe("receipt · Unread · Noise · Work");
    expect(
      suggestViewName(
        { account: "all", lane: "signal", unreadOnly: false, query: "" },
        undefined,
      ),
    ).toBe("My view");
  });
});
