import { useLingui } from "@lingui/react/macro";
import {
  CalendarDaysIcon,
  FileTextIcon,
  HomeIcon,
  LayoutTemplateIcon,
  ListChecksIcon,
  type LucideIcon,
  MailIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";
import { useMemo } from "react";

import { type Tab, type TabInput, useTabs } from "~/store/zustand/tabs";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";

export type AreaId =
  | "home"
  | "notes"
  | "inbox"
  | "tasks"
  | "calendar"
  | "contacts"
  | "templates"
  | "settings";

export type NavArea = {
  id: AreaId;
  icon: LucideIcon;
  /** Second key of the "g then <key>" shortcut. */
  goKey: string;
  /** Tab types that belong to this area, so the rail can show it as active. */
  tabTypes: readonly Tab["type"][];
  target: TabInput;
  /** Local tabs (like Tasks) aren't a TabInput, so they open themselves. */
  open?: () => void;
  /** Home replaces the current tab, like the old sidebar did; the rest open a tab. */
  openIn: "current" | "new";
};

export const NAV_AREAS: readonly NavArea[] = [
  {
    id: "home",
    icon: HomeIcon,
    goKey: "h",
    tabTypes: ["empty", "daily_summary"],
    target: { type: "empty" },
    openIn: "current",
  },
  {
    id: "notes",
    icon: FileTextIcon,
    goKey: "n",
    tabTypes: ["folders", "sessions"],
    target: { type: "folders", id: null },
    openIn: "new",
  },
  {
    id: "inbox",
    icon: MailIcon,
    goKey: "i",
    tabTypes: ["inbox"],
    target: { type: "inbox" },
    openIn: "new",
  },
  {
    id: "tasks",
    icon: ListChecksIcon,
    goKey: "k",
    tabTypes: ["tasks", "task"],
    target: { type: "empty" },
    open: openTasksTab,
    openIn: "new",
  },
  {
    id: "calendar",
    icon: CalendarDaysIcon,
    goKey: "c",
    tabTypes: ["calendar"],
    target: { type: "calendar" },
    openIn: "new",
  },
  {
    id: "contacts",
    icon: UsersIcon,
    goKey: "p",
    tabTypes: ["contacts", "humans", "organizations"],
    target: { type: "contacts" },
    openIn: "new",
  },
  {
    id: "templates",
    icon: LayoutTemplateIcon,
    goKey: "t",
    tabTypes: ["templates"],
    target: { type: "templates" },
    openIn: "new",
  },
];

export const SETTINGS_AREA: NavArea = {
  id: "settings",
  icon: SettingsIcon,
  goKey: ",",
  tabTypes: ["settings"],
  target: { type: "settings", state: { tab: "app" } },
  openIn: "new",
};

export const ALL_AREAS: readonly NavArea[] = [...NAV_AREAS, SETTINGS_AREA];

export function findAreaForTabType(
  type: Tab["type"] | null | undefined,
): NavArea | null {
  if (!type) {
    return null;
  }
  return ALL_AREAS.find((area) => area.tabTypes.includes(type)) ?? null;
}

export function findAreaByGoKey(key: string): NavArea | null {
  const lower = key.toLowerCase();
  return ALL_AREAS.find((area) => area.goKey === lower) ?? null;
}

export function openArea(area: NavArea) {
  if (area.open) {
    area.open();
    return;
  }
  const { openCurrent, openNew } = useTabs.getState();
  if (area.openIn === "current") {
    openCurrent(area.target);
  } else {
    openNew(area.target);
  }
}

export function useAreaLabels(): Record<AreaId, string> {
  const { t } = useLingui();
  return useMemo(
    () => ({
      home: t`Home`,
      notes: t`Notes`,
      inbox: t`Inbox`,
      tasks: t`Tasks`,
      calendar: t`Calendar`,
      contacts: t`Contacts`,
      templates: t`Templates`,
      settings: t`Settings`,
    }),
    [t],
  );
}

/** "G then H" style label for tooltips and the shortcut sheet. */
export function goShortcutLabel(area: NavArea): string {
  return `G ${area.goKey === "," ? "," : area.goKey.toUpperCase()}`;
}
