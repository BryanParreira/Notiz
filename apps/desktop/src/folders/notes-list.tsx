import { Trans, useLingui } from "@lingui/react/macro";
import { format, isToday, isYesterday, parseISO } from "date-fns";
import { FileTextIcon, MoreHorizontalIcon } from "lucide-react";
import { type MouseEvent, useMemo, useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@notiz/ui/components/ui/select";
import { cn } from "@notiz/utils";

import { moveNoteToFolder } from "./actions";
import { type FolderNode, isInFolder, useFolders } from "./hooks";
import {
  groupNotes,
  type NoteGroup,
  type NoteSort,
  sortNotes,
} from "./list-model";
import { useNotesListPrefs } from "./list-prefs";

import { extractPlainText } from "~/search/contexts/engine/utils";
import { useDeleteSession } from "~/session/hooks/useDeleteSession";
import {
  type MenuItemDef,
  useNativeContextMenu,
} from "~/shared/hooks/useNativeContextMenu";
import * as main from "~/store/tinybase/store/main";
import { useTabs } from "~/store/zustand/tabs";

const MAX_NOTES = 100;

const PREVIEW_MAX_LENGTH = 140;

type NoteRow = {
  id: string;
  title: string;
  preview: string;
  folderId: string;
  createdAt: Date;
};

function safeParse(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = parseISO(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Parsing every note's body for a preview is the costly part, so keep the last
// result per note and reuse it until that note's text actually changes.
const previewCache = new Map<string, { raw: string; preview: string }>();

function previewFor(id: string, rawMd: unknown, title: string): string {
  const raw = typeof rawMd === "string" ? rawMd : "";
  let entry = previewCache.get(id);
  if (!entry || entry.raw !== raw) {
    entry = { raw, preview: extractPlainText(raw).trim() };
    previewCache.set(id, entry);
  }
  let preview = entry.preview;
  if (title && preview.startsWith(title)) {
    preview = preview.slice(title.length).trim();
  }
  return preview;
}

function useNotesByDay(
  folderId: string | null,
  limit: number,
  recentOnly: boolean,
  onlyIds: Set<string> | null,
  sort: NoteSort,
  group: NoteGroup,
  filter: string,
) {
  const { t } = useLingui();
  const sessions = main.UI.useTable("sessions", main.STORE_ID);
  const labels = useMemo(
    () => ({
      today: t`Today`,
      yesterday: t`Yesterday`,
      noFolder: t`No folder`,
      all: t`All notes`,
    }),
    [t],
  );

  return useMemo(() => {
    const notes: NoteRow[] = [];
    for (const [id, row] of Object.entries(sessions)) {
      const createdAt = safeParse(row.created_at);
      const noteFolder = String(row.folder_id ?? "");
      if (!createdAt || !isInFolder(noteFolder, folderId)) continue;
      if (onlyIds && !onlyIds.has(id)) continue;
      if (recentOnly && !isToday(createdAt) && !isYesterday(createdAt))
        continue;
      const title = String(row.title || "");
      const preview = previewFor(id, row.raw_md, title);
      if (!title && !preview) continue;

      notes.push({
        id,
        title,
        preview: preview.slice(0, PREVIEW_MAX_LENGTH),
        folderId: noteFolder,
        createdAt,
      });
    }

    const needle = filter.trim().toLowerCase();
    const matching = needle
      ? notes.filter(
          (note) =>
            note.title.toLowerCase().includes(needle) ||
            note.preview.toLowerCase().includes(needle),
        )
      : notes;
    const sorted = sortNotes(matching, sort);
    return {
      total: sorted.length,
      groups: groupNotes(sorted.slice(0, limit), group, labels),
    };
  }, [
    sessions,
    folderId,
    limit,
    recentOnly,
    onlyIds,
    sort,
    group,
    filter,
    labels,
  ]);
}

export function NotesList({
  folderId = null,
  limit = MAX_NOTES,
  recentOnly = false,
  compact = false,
  onlyIds = null,
  empty,
}: {
  folderId?: string | null;
  // When set, only these notes are listed (for example, notes with a tag).
  onlyIds?: Set<string> | null;
  limit?: number;
  // Only notes from today and yesterday, for a short glanceable list.
  recentOnly?: boolean;
  compact?: boolean;
  empty: React.ReactNode;
}) {
  const { t } = useLingui();
  const { sort, group: groupBy, set } = useNotesListPrefs();
  const [filter, setFilter] = useState("");
  const [expanded, setExpanded] = useState(false);
  const { groups, total } = useNotesByDay(
    folderId,
    expanded ? Number.MAX_SAFE_INTEGER : limit,
    recentOnly,
    onlyIds,
    compact ? "newest" : sort,
    compact ? "day" : groupBy,
    filter,
  );
  const folders = useFolders();
  const shown = groups.reduce((sum, g) => sum + g.notes.length, 0);

  if (groups.length === 0 && !filter) {
    return <>{empty}</>;
  }

  return (
    <section className={cn(["flex flex-col", compact ? "gap-3" : "gap-6"])}>
      {!compact && (
        <div
          role="toolbar"
          aria-label={t`Notes list options`}
          className="flex flex-wrap items-center gap-2 px-3"
        >
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={t`Filter notes`}
            aria-label={t`Filter notes`}
            className="border-border bg-card h-8 min-w-0 flex-1 rounded-full border px-3 text-sm outline-none"
          />
          <Select
            value={sort}
            onValueChange={(value) => set({ sort: value as NoteSort })}
          >
            <SelectTrigger
              aria-label={t`Sort`}
              className="bg-card h-8 w-36 rounded-full shadow-none focus:ring-0"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t`Newest first`}</SelectItem>
              <SelectItem value="oldest">{t`Oldest first`}</SelectItem>
              <SelectItem value="title">{t`Title A to Z`}</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={groupBy}
            onValueChange={(value) => set({ group: value as NoteGroup })}
          >
            <SelectTrigger
              aria-label={t`Group`}
              className="bg-card h-8 w-36 rounded-full shadow-none focus:ring-0"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="day">{t`Group by day`}</SelectItem>
              <SelectItem value="month">{t`Group by month`}</SelectItem>
              <SelectItem value="folder">{t`Group by folder`}</SelectItem>
              <SelectItem value="none">{t`No groups`}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}
      {groups.length === 0 && (
        <p className="text-muted-foreground px-3 text-sm">
          <Trans>No notes match.</Trans>
        </p>
      )}
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <h2
            className={cn([
              "text-muted-foreground px-3 text-sm",
              compact ? "pb-0 text-xs" : "pb-1",
            ])}
          >
            {group.label}
          </h2>
          {group.notes.map((note) => (
            <NoteListItem
              key={note.id}
              note={note}
              folders={folders}
              compact={compact}
              showDate={!compact && groupBy !== "day"}
            />
          ))}
        </div>
      ))}
      {!compact && total > shown && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="text-muted-foreground hover:text-foreground self-center text-sm transition-colors"
        >
          <Trans>Show all {total} notes</Trans>
        </button>
      )}
    </section>
  );
}

function NoteListItem({
  note,
  folders,
  compact,
  showDate = false,
}: {
  note: NoteRow;
  folders: FolderNode[];
  compact: boolean;
  showDate?: boolean;
}) {
  const openCurrent = useTabs((state) => state.openCurrent);
  const deleteSession = useDeleteSession();

  const items: MenuItemDef[] = [
    {
      id: `open-${note.id}`,
      text: "Open",
      action: () => openCurrent({ type: "sessions", id: note.id }),
    },
    { separator: true },
    {
      id: `move-${note.id}-none`,
      text: "Move out of folder",
      disabled: note.folderId === "",
      action: () => void moveNoteToFolder(note.id, ""),
    },
    ...folders.slice(0, 30).map(
      (folder): MenuItemDef => ({
        id: `move-${note.id}-${folder.id}`,
        text: `Move to ${folder.id}`,
        disabled: note.folderId === folder.id,
        action: () => void moveNoteToFolder(note.id, folder.id),
      }),
    ),
    { separator: true },
    {
      id: `delete-${note.id}`,
      text: "Delete note",
      action: () => deleteSession(note.id),
    },
  ];

  const showMenu = useNativeContextMenu(items);

  return (
    <div
      onContextMenu={showMenu}
      className={cn([
        "group hover:bg-accent flex items-center gap-4 rounded-xl px-3",
        compact ? "py-1.5" : "py-2.5",
        "transition-colors",
      ])}
    >
      <button
        type="button"
        onClick={() => openCurrent({ type: "sessions", id: note.id })}
        className="flex min-w-0 flex-1 items-center gap-4 text-left"
      >
        <span
          className={cn([
            "bg-secondary text-muted-foreground flex shrink-0 items-center justify-center rounded-lg",
            compact ? "size-8" : "size-10",
          ])}
        >
          <FileTextIcon className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn([
              "text-foreground truncate",
              compact ? "text-sm" : "text-base",
            ])}
          >
            {note.title || <Trans>Untitled</Trans>}
          </span>
          {(note.preview || note.folderId) && (
            <span className="text-muted-foreground truncate text-xs">
              {note.folderId && (
                <span className="text-foreground/70 mr-1.5 font-medium">
                  {note.folderId}
                </span>
              )}
              {note.preview}
            </span>
          )}
        </span>
        <span className="text-muted-foreground shrink-0 text-xs">
          {format(note.createdAt, showDate ? "MMM d, yyyy" : "h:mm a")}
        </span>
      </button>
      <button
        type="button"
        aria-label="Note options"
        onClick={(e: MouseEvent) => void showMenu(e)}
        className="text-muted-foreground hover:text-foreground rounded-full p-1.5 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
      >
        <MoreHorizontalIcon className="size-4" />
      </button>
    </div>
  );
}
