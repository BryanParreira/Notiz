import { Trans, useLingui } from "@lingui/react/macro";
import {
  AlarmClockIcon,
  CalendarDaysIcon,
  CalendarOffIcon,
  CheckCircle2Icon,
  CircleUserRoundIcon,
  LayersIcon,
  ListTodoIcon,
  PlusIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { cn } from "@notiz/utils";

import { useTabs } from "~/store/zustand/tabs";
import { noteColor } from "~/tasks-hub/cells";
import { useTaskItems } from "~/tasks-hub/hooks";
import { useTaskLabels } from "~/tasks-hub/labels";
import {
  notesWithTasks,
  scopeCounts,
  type TaskScope,
} from "~/tasks-hub/model";
import { openTasksTab } from "~/tasks-hub/open-tasks-tab";
import { useTasksPrefs } from "~/tasks-hub/prefs";

const MAX_NOTES = 8;

function Row({
  icon,
  label,
  count,
  active,
  onClick,
  trailing,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  count?: number;
  active: boolean;
  onClick: () => void;
  trailing?: React.ReactNode;
}) {
  return (
    <div
      className={cn([
        "group/row flex items-center rounded-lg transition-colors",
        active
          ? "bg-sidebar-accent text-foreground"
          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
      ])}
    >
      <button
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-1.5 text-left text-sm"
      >
        <span className="flex size-4 shrink-0 items-center justify-center">
          {icon}
        </span>
        <span
          className={cn(["min-w-0 flex-1 truncate", active && "font-medium"])}
        >
          {label}
        </span>
        {count ? (
          <span className="text-muted-foreground/70 text-xs tabular-nums">
            {count}
          </span>
        ) : null}
      </button>
      {trailing}
    </div>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4 flex flex-col gap-0.5">
      <div className="flex h-6 items-center justify-between px-3">
        <span className="text-muted-foreground text-xs">{title}</span>
        {action}
      </div>
      {children}
    </div>
  );
}

/**
 * The Tasks panel: built-in views, saved views, the notes that hold tasks,
 * and views by date. Picking one changes what the Tasks page shows.
 */
export function SidebarTasks() {
  const { t } = useLingui();
  const labels = useTaskLabels();
  const items = useTaskItems();
  const now = useMemo(() => new Date(), [items]);
  const counts = useMemo(() => scopeCounts(items, now), [items, now]);
  const notes = useMemo(() => notesWithTasks(items), [items]);
  const prefs = useTasksPrefs();
  const onTasks = useTabs((state) => state.currentTab?.type === "tasks");
  const [naming, setNaming] = useState(false);
  const [showAllNotes, setShowAllNotes] = useState(false);

  const plain = !prefs.noteId && !prefs.savedViewId;
  const isScope = (scope: TaskScope) =>
    onTasks && plain && prefs.scope === scope;
  const go = (action: () => void) => {
    action();
    openTasksTab();
  };

  const scopeRow = (scope: TaskScope, icon: React.ReactNode) => (
    <Row
      key={scope}
      icon={icon}
      label={labels.scope[scope]}
      count={counts[scope]}
      active={isScope(scope)}
      onClick={() => go(() => prefs.openScope(scope))}
    />
  );

  return (
    <div className="scrollbar-hide flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pt-2 pb-4">
      <button
        type="button"
        onClick={() =>
          go(() => prefs.set({ composing: true, view: "list" }))
        }
        className="border-border bg-card hover:bg-accent text-foreground mx-1 mb-3 flex h-9 items-center gap-2 rounded-lg border px-3 text-sm shadow-xs transition-colors"
      >
        <PlusIcon size={15} />
        <Trans>New task</Trans>
      </button>

      <div className="flex flex-col gap-0.5">
        {scopeRow("all", <CircleUserRoundIcon size={15} />)}
        {scopeRow("everything", <ListTodoIcon size={15} />)}
        {scopeRow("done", <CheckCircle2Icon size={15} />)}
        {prefs.savedViews.map((view) => (
          <Row
            key={view.id}
            icon={<LayersIcon size={15} />}
            label={view.name}
            active={onTasks && prefs.savedViewId === view.id}
            onClick={() => go(() => prefs.openSavedView(view.id))}
            trailing={
              <button
                type="button"
                aria-label={t`Delete view ${view.name}`}
                onClick={() => prefs.deleteSavedView(view.id)}
                className="hover:text-foreground mr-1.5 hidden size-5 items-center justify-center rounded group-hover/row:flex"
              >
                <XIcon size={12} />
              </button>
            }
          />
        ))}
        {naming ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get("name");
              if (typeof name === "string" && name.trim()) {
                prefs.saveView(name);
                openTasksTab();
              }
              setNaming(false);
            }}
            className="flex items-center gap-2.5 px-3 py-1"
          >
            <LayersIcon size={15} className="text-muted-foreground" />
            <input
              name="name"
              autoFocus
              placeholder={t`View name`}
              aria-label={t`View name`}
              onBlur={() => setNaming(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setNaming(false);
              }}
              className="border-primary min-w-0 flex-1 border-b bg-transparent text-sm outline-hidden"
            />
          </form>
        ) : (
          <Row
            icon={<PlusIcon size={15} />}
            label={<Trans>Save current view</Trans>}
            active={false}
            onClick={() => setNaming(true)}
          />
        )}
      </div>

      <Section title={<Trans>Notes</Trans>}>
        {notes.length === 0 && (
          <span className="text-muted-foreground/70 px-3 py-1 text-xs">
            <Trans>Notes with open tasks show up here.</Trans>
          </span>
        )}
        {(showAllNotes ? notes : notes.slice(0, MAX_NOTES)).map((note) => (
          <Row
            key={note.id}
            icon={
              <span
                className={cn(["size-2 rounded-full", noteColor(note.id)])}
              />
            }
            label={note.title}
            count={note.open}
            active={onTasks && prefs.noteId === note.id && !prefs.savedViewId}
            onClick={() => go(() => prefs.openNote(note.id))}
          />
        ))}
        {notes.length > MAX_NOTES && (
          <button
            type="button"
            onClick={() => setShowAllNotes((v) => !v)}
            className="text-muted-foreground hover:text-foreground px-3 py-1 text-left text-xs"
          >
            {showAllNotes ? (
              <Trans>Show fewer</Trans>
            ) : (
              <Trans>Show all {notes.length}</Trans>
            )}
          </button>
        )}
      </Section>

      <Section title={<Trans>Time</Trans>}>
        {scopeRow("today", <SunIcon size={15} />)}
        {scopeRow("upcoming", <CalendarDaysIcon size={15} />)}
        {scopeRow(
          "overdue",
          <AlarmClockIcon
            size={15}
            className={counts.overdue > 0 ? "text-red-500" : undefined}
          />,
        )}
        {scopeRow("no_date", <CalendarOffIcon size={15} />)}
      </Section>
    </div>
  );
}
