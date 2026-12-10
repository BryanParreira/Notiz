import { useLingui } from "@lingui/react/macro";

import { cn } from "@notiz/utils";

import {
  findAreaForTabType,
  goShortcutLabel,
  NAV_AREAS,
  type NavArea,
  openArea,
  SETTINGS_AREA,
  useAreaLabels,
} from "~/shared/navigation/areas";
import { useTabs } from "~/store/zustand/tabs";

export const RAIL_WIDTH_PX = 48;

/**
 * The narrow column of area icons at the far left of the sidebar.
 * Each icon switches the panel next to it, like an app's main sections.
 */
export function AppRail() {
  const { t } = useLingui();
  const labels = useAreaLabels();
  const currentType = useTabs((state) => state.currentTab?.type);
  const activeId = findAreaForTabType(currentType)?.id ?? null;

  return (
    <nav
      aria-label={t`App sections`}
      data-app-rail
      style={{ width: RAIL_WIDTH_PX }}
      className="flex h-full shrink-0 flex-col items-center gap-1 pt-12 pb-3"
    >
      {NAV_AREAS.map((area) => (
        <RailButton
          key={area.id}
          area={area}
          label={labels[area.id]}
          active={activeId === area.id}
        />
      ))}
      <div data-tauri-drag-region className="w-full flex-1" />
      <RailButton
        area={SETTINGS_AREA}
        label={labels.settings}
        active={activeId === SETTINGS_AREA.id}
      />
    </nav>
  );
}

function RailButton({
  area,
  label,
  active,
}: {
  area: NavArea;
  label: string;
  active: boolean;
}) {
  const Icon = area.icon;

  return (
    <button
      type="button"
      aria-label={label}
      aria-current={active ? "page" : undefined}
      title={`${label}  ${goShortcutLabel(area)}`}
      data-rail-area={area.id}
      onClick={() => openArea(area)}
      className={cn([
        "flex size-9 shrink-0 items-center justify-center rounded-lg",
        "transition-colors duration-150",
        "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-hidden",
        active
          ? "bg-sidebar-accent text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      ])}
    >
      <Icon size={18} strokeWidth={active ? 2.1 : 1.75} />
    </button>
  );
}
