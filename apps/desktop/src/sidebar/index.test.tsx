import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  currentTab: { type: "empty" } as { type: string } | null,
}));

vi.mock("~/store/zustand/tabs", () => ({
  useTabs: (
    selector: (state: {
      currentTab: typeof mocks.currentTab;
      openCurrent: () => void;
      openNew: () => void;
    }) => unknown,
  ) =>
    selector({
      currentTab: mocks.currentTab,
      openCurrent: vi.fn(),
      openNew: vi.fn(),
    }),
}));

vi.mock("~/sidebar/folders", () => ({
  SidebarFolders: () => <div data-testid="folders" />,
}));

vi.mock("~/contexts/shell", () => ({
  useShell: () => ({
    chat: { mode: "FloatingClosed", sendEvent: vi.fn() },
  }),
}));

vi.mock("~/sidebar/toast", () => ({
  ToastArea: () => <div data-testid="toast-area" />,
}));

vi.mock("~/sidebar/calendar", () => ({
  CalendarNav: () => <div data-testid="calendar-nav" />,
}));

vi.mock("./home", () => ({
  SidebarHome: () => <div data-testid="home-panel" />,
}));

vi.mock("~/sidebar/settings", () => ({
  SettingsNav: () => <div data-testid="settings-nav" />,
}));

vi.mock("~/sidebar/templates", () => ({
  TemplatesNav: () => <div data-testid="templates-nav" />,
}));

import { LeftSidebar } from "./index";

describe("LeftSidebar", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    mocks.currentTab = { type: "empty" };
  });

  it("shows the rail, the panel title, the day panel and footer", () => {
    const { container } = render(<LeftSidebar />);
    const panel = container.querySelector("[data-sidebar-panel]");

    expect(screen.getByTestId("home-panel")).toBeTruthy();
    expect(screen.queryByTestId("folders")).toBeNull();
    expect(panel?.className).toContain("pt-0");
    expect(
      screen.getByRole("navigation", { name: "App sections" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Home" })).toBeTruthy();
    expect(screen.getByLabelText("Private, on this device")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Settings" })).toBeTruthy();
  });

  it("marks the area of the open tab as current in the rail", () => {
    mocks.currentTab = { type: "sessions" };

    render(<LeftSidebar />);

    expect(
      screen
        .getByRole("button", { name: "Notes" })
        .getAttribute("aria-current"),
    ).toBe("page");
    expect(
      screen.getByRole("button", { name: "Home" }).getAttribute("aria-current"),
    ).toBeNull();
    expect(screen.getByRole("heading", { name: "Notes" })).toBeTruthy();
    expect(screen.getByTestId("folders")).toBeTruthy();
    expect(screen.queryByTestId("home-panel")).toBeNull();
  });

  it.each([
    ["settings", "settings-nav"],
    ["calendar", "calendar-nav"],
    ["templates", "templates-nav"],
  ])("keeps %s below the window chrome", (type, testId) => {
    mocks.currentTab = { type };

    const { container } = render(<LeftSidebar />);
    const classList =
      container.querySelector("[data-sidebar-panel]")?.className.split(" ") ??
      [];

    expect(screen.getByTestId(testId)).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: "App sections" }),
    ).toBeTruthy();
    expect(classList).toContain("pt-11");
    expect(classList).not.toContain("pt-0");
  });
});
