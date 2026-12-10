import { create } from "zustand";

import { type Tab, uniqueIdfromTab, useTabs } from "~/store/zustand/tabs";

/**
 * Split view keeps a second tab open beside the current one. Only the id of
 * that tab is stored; it is shown while the tab is still open.
 */
type SplitState = {
  secondaryId: string | null;
  setSecondary: (id: string | null) => void;
};

export const useSplitView = create<SplitState>((set) => ({
  secondaryId: null,
  setSecondary: (secondaryId) => set({ secondaryId }),
}));

/** The tab next to the current one: the one before it, else the one after. */
export function pickSplitPartner(tabs: Tab[], current: Tab | null): Tab | null {
  if (!current) return null;
  const currentId = uniqueIdfromTab(current);
  const index = tabs.findIndex((tab) => uniqueIdfromTab(tab) === currentId);
  if (index === -1) return null;
  return tabs[index - 1] ?? tabs[index + 1] ?? null;
}

export function toggleSplitView(): boolean {
  const { secondaryId, setSecondary } = useSplitView.getState();
  if (secondaryId) {
    setSecondary(null);
    return true;
  }
  const { tabs, currentTab } = useTabs.getState();
  const partner = pickSplitPartner(tabs, currentTab);
  if (!partner) return false;
  setSecondary(uniqueIdfromTab(partner));
  return true;
}

/** Swaps the two sides: the tab on the right becomes the current tab. */
export function swapSplitView() {
  const { secondaryId, setSecondary } = useSplitView.getState();
  const { tabs, currentTab, select } = useTabs.getState();
  const secondary = tabs.find((tab) => uniqueIdfromTab(tab) === secondaryId);
  if (!secondary || !currentTab) return;
  setSecondary(uniqueIdfromTab(currentTab));
  select(secondary);
}

export function resolveSecondary(
  tabs: Tab[],
  current: Tab | null,
  secondaryId: string | null,
): Tab | null {
  if (!secondaryId || !current) return null;
  if (uniqueIdfromTab(current) === secondaryId) return null;
  return tabs.find((tab) => uniqueIdfromTab(tab) === secondaryId) ?? null;
}
