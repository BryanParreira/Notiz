import { Trans } from "@lingui/react/macro";
import { LockIcon } from "lucide-react";

import { findAreaForTabType, useAreaLabels } from "~/shared/navigation/areas";
import { useTabs } from "~/store/zustand/tabs";

/**
 * Names the area the panel belongs to (Home, Notes, Inbox), so the panel
 * reads as the rail's contextual side, the way a section header does.
 */
export function SidebarPanelTitle() {
  const labels = useAreaLabels();
  const currentType = useTabs((state) => state.currentTab?.type);
  const area = findAreaForTabType(currentType);
  const title = labels[area?.id ?? "home"];

  return (
    <h2 className="text-foreground px-3 pb-1 font-sans text-sm font-medium select-none">
      {title}
    </h2>
  );
}

export function SidebarFooter() {
  return (
    <div className="flex flex-col gap-1 px-2 pt-2 pb-3">
      <div
        className="text-muted-foreground flex items-center gap-1.5 px-3 pt-1 text-xs"
        title="Everything stays on this device"
      >
        <LockIcon
          size={11}
          aria-label="Private, on this device"
          className="text-primary shrink-0"
        />
        <Trans>Stored on this device</Trans>
      </div>
    </div>
  );
}
