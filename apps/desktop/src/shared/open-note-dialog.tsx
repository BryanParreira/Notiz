import { Trans, useLingui } from "@lingui/react/macro";
import { Command as CommandPrimitive } from "cmdk";
import {
  Columns2Icon,
  FileTextIcon,
  KeyboardIcon,
  LayoutTemplateIcon,
  type LucideIcon,
  SearchIcon,
  SquarePenIcon,
  UserIcon,
  XIcon,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useHotkeys } from "react-hotkeys-hook";

import { cn } from "@notiz/utils";

import { useSearchEngine } from "~/search/contexts/engine";
import {
  contactMatches,
  type NoteFacts,
  noteMatches,
  OPERATOR_HINTS,
  parseQuery,
} from "~/search/operators/parse";
import { useMainContentCenterOffset } from "~/shared/main/content-offset";
import {
  ALL_AREAS,
  goShortcutLabel,
  openArea,
  useAreaLabels,
} from "~/shared/navigation/areas";
import { useShortcutSheet } from "~/shared/navigation/shortcuts";
import { toggleSplitView } from "~/shared/navigation/split-view";
import { openTemplatePicker } from "~/shared/template-picker";
import { useNewNote } from "~/shared/useNewNote";
import * as main from "~/store/tinybase/store/main";
import { useTabs } from "~/store/zustand/tabs";

const MAX_RECENT_DISPLAY = 5;
const MAX_TEXT_MATCHES = 8;

type PaletteAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  hint?: string;
  run: () => void;
};

type TextMatch = {
  id: string;
  type: "session" | "human" | "organization";
  title: string;
};

export function filterActions(
  actions: PaletteAction[],
  query: string,
): PaletteAction[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return actions;
  }
  return actions.filter((action) =>
    action.label.toLowerCase().includes(needle),
  );
}

type OpenNoteDialogContextValue = {
  open: () => void;
};

type Session = {
  id: string;
  title: string;
  createdAt: string;
};

const OpenNoteDialogContext = createContext<OpenNoteDialogContextValue | null>(
  null,
);

export function OpenNoteDialogProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const openDialog = useCallback(() => {
    setOpen(true);
  }, []);

  useHotkeys("mod+k", openDialog, {
    preventDefault: true,
    enableOnFormTags: true,
    enableOnContentEditable: true,
  });

  const value = useMemo(() => ({ open: openDialog }), [openDialog]);

  return (
    <OpenNoteDialogContext.Provider value={value}>
      {children}
      {open && <OpenNoteDialog onOpenChange={setOpen} />}
    </OpenNoteDialogContext.Provider>
  );
}

export function useOpenNoteDialog() {
  const context = useContext(OpenNoteDialogContext);
  if (!context) {
    throw new Error(
      "useOpenNoteDialog must be used within OpenNoteDialogProvider",
    );
  }
  return context;
}

function OpenNoteDialog({
  onOpenChange,
}: {
  onOpenChange: (open: boolean) => void;
}) {
  const mainContentCenterOffset = useMainContentCenterOffset();
  const { t } = useLingui();
  const [query, setQuery] = useState("");
  const openCurrent = useTabs((state) => state.openCurrent);
  const recentlyOpenedSessionIds = useTabs(
    (state) => state.recentlyOpenedSessionIds,
  );

  const sessionIds = main.UI.useRowIds("sessions", main.STORE_ID);
  const store = main.UI.useStore(main.STORE_ID);

  const sessionsMap = useMemo(() => {
    if (!store || !sessionIds) return new Map<string, Session>();

    const map = new Map<string, Session>();
    for (const id of sessionIds) {
      map.set(id, {
        id,
        title:
          (store.getCell("sessions", id, "title") as string) || t`Untitled`,
        createdAt: store.getCell("sessions", id, "created_at") as string,
      });
    }
    return map;
  }, [sessionIds, store]);

  const allSessionsSortedByDate = useMemo(() => {
    return Array.from(sessionsMap.values()).sort((a, b) => {
      if (!a.createdAt || !b.createdAt) return 0;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [sessionsMap]);

  const recentSessions = useMemo(() => {
    return recentlyOpenedSessionIds
      .slice(0, MAX_RECENT_DISPLAY)
      .map((id) => sessionsMap.get(id))
      .filter((s): s is Session => s !== undefined);
  }, [recentlyOpenedSessionIds, sessionsMap]);

  const recentSessionIdSet = useMemo(() => {
    return new Set(recentSessions.map((s) => s.id));
  }, [recentSessions]);

  const otherSessions = useMemo(() => {
    return allSessionsSortedByDate.filter((s) => !recentSessionIdSet.has(s.id));
  }, [allSessionsSortedByDate, recentSessionIdSet]);

  const parsed = useMemo(() => parseQuery(query), [query]);
  const tagLinks = main.UI.useTable("mapping_tag_session", main.STORE_ID);
  const taskRows = main.UI.useTable("tasks", main.STORE_ID);

  // Facts the operators look at, built only once an operator is typed.
  const noteFacts = useMemo(() => {
    const facts = new Map<string, NoteFacts>();
    if (!parsed.hasOperators || !store) return facts;
    const get = (id: string): NoteFacts => {
      let entry = facts.get(id);
      if (!entry) {
        entry = {
          createdAt: sessionsMap.get(id)?.createdAt ?? null,
          folderId: String(store.getCell("sessions", id, "folder_id") ?? ""),
          tags: [],
          openTasks: 0,
          doneTasks: 0,
        };
        facts.set(id, entry);
      }
      return entry;
    };
    for (const id of sessionsMap.keys()) get(id);
    for (const row of Object.values(tagLinks)) {
      const sessionId = String(row.session_id ?? "");
      if (facts.has(sessionId) && typeof row.tag_id === "string") {
        get(sessionId).tags.push(row.tag_id.toLowerCase());
      }
    }
    for (const row of Object.values(taskRows)) {
      const sessionId = String(row.source_id ?? "");
      if (!facts.has(sessionId)) continue;
      if (row.status === "done") get(sessionId).doneTasks += 1;
      else get(sessionId).openTasks += 1;
    }
    return facts;
  }, [parsed.hasOperators, store, sessionsMap, tagLinks, taskRows]);

  const sessionPasses = useCallback(
    (session: Session) => {
      if (parsed.hasOperators) {
        const facts = noteFacts.get(session.id);
        if (!facts || !noteMatches(facts, parsed)) return false;
      }
      return (
        !parsed.text ||
        session.title.toLowerCase().includes(parsed.text.toLowerCase())
      );
    },
    [parsed, noteFacts],
  );

  const filteredRecentSessions = useMemo(() => {
    if (!query.trim()) return recentSessions;
    return recentSessions.filter(sessionPasses);
  }, [recentSessions, query, sessionPasses]);

  const filteredOtherSessions = useMemo(() => {
    if (!query.trim()) return otherSessions;
    return otherSessions.filter(sessionPasses);
  }, [otherSessions, query, sessionPasses]);

  const areaLabels = useAreaLabels();
  const createNewNote = useNewNote({ behavior: "current" });
  const { search } = useSearchEngine();

  const actions = useMemo<PaletteAction[]>(
    () => [
      {
        id: "new-note",
        label: t`New note`,
        icon: SquarePenIcon,
        hint: "C N",
        run: createNewNote,
      },
      {
        id: "new-from-template",
        label: t`New note from a template`,
        icon: LayoutTemplateIcon,
        hint: "C T",
        run: () => openTemplatePicker(),
      },
      ...ALL_AREAS.map((area) => ({
        id: `go-${area.id}`,
        label: t`Go to ${areaLabels[area.id]}`,
        icon: area.icon,
        hint: goShortcutLabel(area),
        run: () => openArea(area),
      })),
      {
        id: "split-view",
        label: t`Toggle split view`,
        icon: Columns2Icon,
        hint: "⌘ \\",
        run: () => {
          toggleSplitView();
        },
      },
      {
        id: "shortcuts",
        label: t`Show keyboard shortcuts`,
        icon: KeyboardIcon,
        hint: "?",
        run: () => useShortcutSheet.getState().setOpen(true),
      },
    ],
    [areaLabels, createNewNote, t],
  );

  // Operators mean "find notes", so commands step aside.
  const filteredActions = useMemo(
    () => (parsed.hasOperators ? [] : filterActions(actions, query)),
    [actions, query, parsed.hasOperators],
  );

  const [textMatches, setTextMatches] = useState<TextMatch[]>([]);
  useEffect(() => {
    const trimmed = parsed.text;
    if (trimmed.length < 2) {
      setTextMatches([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void search(trimmed).then((hits) => {
        if (cancelled) {
          return;
        }
        setTextMatches(
          hits.slice(0, MAX_TEXT_MATCHES).map((hit) => ({
            id: hit.document.id,
            type: hit.document.type,
            title: hit.document.title || t`Untitled`,
          })),
        );
      });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [parsed.text, search, t]);

  const titleMatchIds = useMemo(
    () =>
      new Set(
        [...filteredRecentSessions, ...filteredOtherSessions].map((s) => s.id),
      ),
    [filteredRecentSessions, filteredOtherSessions],
  );
  const bodyMatches = useMemo(
    () =>
      textMatches.filter((match) => {
        if (match.type !== "session" || titleMatchIds.has(match.id)) {
          return false;
        }
        if (!parsed.hasOperators) return true;
        const facts = noteFacts.get(match.id);
        return Boolean(facts && noteMatches(facts, parsed));
      }),
    [textMatches, titleMatchIds, parsed, noteFacts],
  );
  const peopleMatches = useMemo(
    () =>
      textMatches.filter(
        (match) =>
          match.type !== "session" &&
          contactMatches(
            match.type === "organization" ? "company" : "person",
            parsed,
          ),
      ),
    [textMatches, parsed],
  );

  const hasAnyResults =
    filteredActions.length > 0 ||
    filteredRecentSessions.length > 0 ||
    filteredOtherSessions.length > 0 ||
    bodyMatches.length > 0 ||
    peopleMatches.length > 0;

  const focusInput = useCallback((node: HTMLInputElement | null) => {
    node?.focus();
  }, []);

  const handleSelect = useCallback(
    (sessionId: string) => {
      onOpenChange(false);
      openCurrent({ type: "sessions", id: sessionId });
    },
    [onOpenChange, openCurrent],
  );

  const handleAction = useCallback(
    (action: PaletteAction) => {
      onOpenChange(false);
      action.run();
    },
    [onOpenChange],
  );

  const handlePerson = useCallback(
    (match: TextMatch) => {
      onOpenChange(false);
      if (match.type === "organization") {
        openCurrent({ type: "organizations", id: match.id });
      } else {
        openCurrent({ type: "humans", id: match.id });
      }
    },
    [onOpenChange, openCurrent],
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/20 backdrop-blur-xs"
      onClick={() => onOpenChange(false)}
    >
      <div
        data-tauri-drag-region
        className="absolute top-0 right-0 left-0 h-[15%]"
        onClick={(e) => e.stopPropagation()}
      />
      <div
        className="absolute top-[15%] left-1/2 w-full max-w-lg -translate-x-1/2 px-4"
        style={{ marginLeft: mainContentCenterOffset }}
      >
        <div
          className={cn([
            "border-border/80 bg-background rounded-2xl border",
            "shadow-[0_25px_50px_-12px_rgba(0,0,0,0.25)]",
            "overflow-hidden",
          ])}
          onClick={(e) => e.stopPropagation()}
        >
          <CommandPrimitive
            shouldFilter={false}
            className="flex flex-col"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onOpenChange(false);
              }
            }}
          >
            <div className="border-border/60 flex items-center gap-3 border-b px-4 py-3">
              <SearchIcon className="text-muted-foreground h-4 w-4 shrink-0" />
              <CommandPrimitive.Input
                ref={focusInput}
                value={query}
                onValueChange={setQuery}
                placeholder={t`Search notes or type a command…`}
                className={cn([
                  "flex-1 bg-transparent text-sm",
                  "placeholder:text-muted-foreground outline-hidden",
                ])}
              />
              <button
                aria-label={t`Close`}
                onClick={() => onOpenChange(false)}
                className={cn([
                  "h-5 w-5 rounded-full",
                  "flex items-center justify-center",
                  "bg-accent/80 hover:bg-accent/80",
                  "text-muted-foreground text-xs",
                  "transition-colors",
                ])}
              >
                <XIcon className="h-3 w-3" />
              </button>
            </div>

            <CommandPrimitive.List className="max-h-80 overflow-y-auto p-2">
              {!hasAnyResults ? (
                <CommandPrimitive.Empty className="text-muted-foreground py-6 text-center text-sm">
                  <Trans>Nothing matches.</Trans>
                </CommandPrimitive.Empty>
              ) : (
                <>
                  {filteredRecentSessions.length > 0 && (
                    <CommandPrimitive.Group
                      className={
                        filteredOtherSessions.length > 0 ? "pb-1.5" : ""
                      }
                      heading={
                        <div className="text-muted-foreground px-2 py-1.5 text-xs font-medium tracking-wider uppercase">
                          <Trans>Recent</Trans>
                        </div>
                      }
                    >
                      {filteredRecentSessions.map((session) => (
                        <CommandPrimitive.Item
                          key={`recent-${session.id}`}
                          value={`recent-${session.id}`}
                          onSelect={() => handleSelect(session.id)}
                          className={cn([
                            "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
                            "text-muted-foreground text-sm",
                            "data-[selected=true]:bg-accent/60",
                            "transition-colors",
                          ])}
                        >
                          <FileTextIcon className="text-muted-foreground h-4 w-4 shrink-0" />
                          <span className="text-foreground truncate">
                            {session.title}
                          </span>
                        </CommandPrimitive.Item>
                      ))}
                    </CommandPrimitive.Group>
                  )}

                  {filteredActions.length > 0 && (
                    <CommandPrimitive.Group
                      className="pb-1.5"
                      heading={
                        <PaletteHeading
                          divider={filteredRecentSessions.length > 0}
                        >
                          <Trans>Actions</Trans>
                        </PaletteHeading>
                      }
                    >
                      {filteredActions.map((action) => (
                        <PaletteItem
                          key={action.id}
                          value={`action-${action.id}`}
                          icon={action.icon}
                          label={action.label}
                          hint={action.hint}
                          onSelect={() => handleAction(action)}
                        />
                      ))}
                    </CommandPrimitive.Group>
                  )}

                  {filteredOtherSessions.length > 0 && (
                    <CommandPrimitive.Group
                      heading={
                        <div className="flex flex-col gap-3">
                          {(filteredRecentSessions.length > 0 ||
                            filteredActions.length > 0) && (
                            <div className="bg-accent mx-2 h-px" />
                          )}
                          <div className="text-muted-foreground px-2 py-1.5 text-xs font-medium tracking-wider uppercase">
                            <Trans>All Notes</Trans>
                          </div>
                        </div>
                      }
                    >
                      {filteredOtherSessions.map((session) => (
                        <CommandPrimitive.Item
                          key={session.id}
                          value={session.id}
                          onSelect={() => handleSelect(session.id)}
                          className={cn([
                            "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
                            "text-muted-foreground text-sm",
                            "data-[selected=true]:bg-accent/60",
                            "transition-colors",
                          ])}
                        >
                          <FileTextIcon className="text-muted-foreground h-4 w-4 shrink-0" />
                          <span className="text-foreground truncate">
                            {session.title}
                          </span>
                        </CommandPrimitive.Item>
                      ))}
                    </CommandPrimitive.Group>
                  )}

                  {bodyMatches.length > 0 && (
                    <CommandPrimitive.Group
                      heading={
                        <PaletteHeading divider>
                          <Trans>In note text</Trans>
                        </PaletteHeading>
                      }
                    >
                      {bodyMatches.map((match) => (
                        <PaletteItem
                          key={`text-${match.id}`}
                          value={`text-${match.id}`}
                          icon={FileTextIcon}
                          label={match.title}
                          onSelect={() => handleSelect(match.id)}
                        />
                      ))}
                    </CommandPrimitive.Group>
                  )}

                  {peopleMatches.length > 0 && (
                    <CommandPrimitive.Group
                      heading={
                        <PaletteHeading divider>
                          <Trans>People and companies</Trans>
                        </PaletteHeading>
                      }
                    >
                      {peopleMatches.map((match) => (
                        <PaletteItem
                          key={`person-${match.id}`}
                          value={`person-${match.id}`}
                          icon={UserIcon}
                          label={match.title}
                          onSelect={() => handlePerson(match)}
                        />
                      ))}
                    </CommandPrimitive.Group>
                  )}
                </>
              )}
            </CommandPrimitive.List>
            <div className="border-border/60 text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 border-t px-4 py-2 text-[11px]">
              <span>
                <Trans>Filters:</Trans>
              </span>
              {OPERATOR_HINTS.map((hint) => (
                <button
                  key={hint}
                  type="button"
                  // Keep focus in the search field so typing carries on.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() =>
                    setQuery((current) =>
                      current && !current.endsWith(" ")
                        ? `${current} ${hint}`
                        : `${current}${hint}`,
                    )
                  }
                  className="hover:text-foreground font-mono transition-colors"
                >
                  {hint}
                </button>
              ))}
            </div>
          </CommandPrimitive>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function PaletteHeading({
  children,
  divider = false,
}: {
  children: React.ReactNode;
  divider?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      {divider && <div className="bg-accent mx-2 h-px" />}
      <div className="text-muted-foreground px-2 py-1.5 text-xs font-medium tracking-wider uppercase">
        {children}
      </div>
    </div>
  );
}

function PaletteItem({
  value,
  icon: Icon,
  label,
  hint,
  onSelect,
}: {
  value: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  onSelect: () => void;
}) {
  return (
    <CommandPrimitive.Item
      value={value}
      onSelect={onSelect}
      className={cn([
        "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5",
        "text-muted-foreground text-sm",
        "data-[selected=true]:bg-accent/60",
        "transition-colors",
      ])}
    >
      <Icon className="text-muted-foreground h-4 w-4 shrink-0" />
      <span className="text-foreground min-w-0 flex-1 truncate">{label}</span>
      {hint ? (
        <span className="text-muted-foreground shrink-0 font-mono text-[11px]">
          {hint}
        </span>
      ) : null}
    </CommandPrimitive.Item>
  );
}
