import { id } from "~/shared/utils";
import { type Tab, useTabs } from "~/store/zustand/tabs";

/** Tasks is a local tab, so it's opened by hand like the daily page. */
export function openTasksTab() {
  const { tabs, select } = useTabs.getState();
  const existing = tabs.find((tab) => tab.type === "tasks");
  if (existing) {
    select(existing);
    return;
  }

  const next: Tab = {
    type: "tasks",
    active: true,
    slotId: id(),
    pinned: false,
  };
  useTabs.setState({
    tabs: [...tabs.map((tab) => ({ ...tab, active: false })), next],
    currentTab: next,
  });
}
