import { useLingui } from "@lingui/react/macro";
import { ArrowLeftRightIcon, XIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@notiz/ui/components/ui/resizable";

import { ClassicMainTabContent } from "./tab-content";

import {
  findAreaForTabType,
  useAreaLabels,
} from "~/shared/navigation/areas";
import {
  resolveSecondary,
  swapSplitView,
  toggleSplitView,
  useSplitView,
} from "~/shared/navigation/split-view";
import * as main from "~/store/tinybase/store/main";
import { type Tab, uniqueIdfromTab, useTabs } from "~/store/zustand/tabs";

/** The main area: the current tab, plus a second tab beside it in split view. */
export function SplitMainContent({ currentTab }: { currentTab: Tab | null }) {
  const tabs = useTabs((state) => state.tabs);
  const secondaryId = useSplitView((state) => state.secondaryId);
  const setSecondary = useSplitView((state) => state.setSecondary);
  const secondary = resolveSecondary(tabs, currentTab, secondaryId);
  const previousCurrentId = useRef<string | null>(null);

  useHotkeys("mod+backslash", () => toggleSplitView(), {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
  });

  // Picking the right-hand tab in the tab bar swaps the sides instead of
  // showing the same tab twice; closing it ends split view.
  const currentId = currentTab ? uniqueIdfromTab(currentTab) : null;
  useEffect(() => {
    const previous = previousCurrentId.current;
    previousCurrentId.current = currentId;
    if (!secondaryId) return;
    if (currentId === secondaryId) {
      setSecondary(previous && previous !== currentId ? previous : null);
      return;
    }
    if (!tabs.some((tab) => uniqueIdfromTab(tab) === secondaryId)) {
      setSecondary(null);
    }
  }, [currentId, secondaryId, tabs, setSecondary]);

  if (!currentTab) return null;

  const primary = (
    <ClassicMainTabContent
      key={uniqueIdfromTab(currentTab)}
      tab={currentTab}
    />
  );
  if (!secondary) return primary;

  return (
    <ResizablePanelGroup
      direction="horizontal"
      autoSaveId="classic-main-split-v1"
      className="h-full min-h-0"
    >
      <ResizablePanel id="split-primary" order={1} minSize={25}>
        <div className="h-full min-h-0 overflow-auto">{primary}</div>
      </ResizablePanel>
      <ResizableHandle className="bg-border w-px" />
      <ResizablePanel id="split-secondary" order={2} minSize={25}>
        <div
          data-split-secondary
          className="border-border flex h-full min-h-0 flex-col border-l"
        >
          <SplitHeader tab={secondary} />
          <div className="min-h-0 flex-1 overflow-auto">
            <ClassicMainTabContent
              key={`split-${uniqueIdfromTab(secondary)}`}
              tab={secondary}
            />
          </div>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

function SplitHeader({ tab }: { tab: Tab }) {
  const { t } = useLingui();
  const labels = useAreaLabels();
  const sessionTitle = main.UI.useCell(
    "sessions",
    tab.type === "sessions" ? tab.id : "",
    "title",
    main.STORE_ID,
  );
  const area = findAreaForTabType(tab.type);
  const title =
    tab.type === "sessions"
      ? (typeof sessionTitle === "string" && sessionTitle) || t`Untitled`
      : area
        ? labels[area.id]
        : "";

  return (
    <div className="border-border flex h-9 shrink-0 items-center gap-2 border-b px-3">
      <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">
        {title}
      </span>
      <button
        type="button"
        aria-label={t`Swap sides`}
        title={t`Swap sides`}
        onClick={swapSplitView}
        className="text-muted-foreground hover:bg-accent hover:text-foreground rounded p-1 transition-colors"
      >
        <ArrowLeftRightIcon size={13} />
      </button>
      <button
        type="button"
        aria-label={t`Close split view`}
        title={t`Close split view (⌘\\)`}
        onClick={() => useSplitView.getState().setSecondary(null)}
        className="text-muted-foreground hover:bg-accent hover:text-foreground rounded p-1 transition-colors"
      >
        <XIcon size={13} />
      </button>
    </div>
  );
}
