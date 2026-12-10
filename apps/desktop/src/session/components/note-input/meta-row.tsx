import { format, isValid, parseISO } from "date-fns";
import {
  CalendarIcon,
  FolderIcon,
  FolderPlusIcon,
  UserRoundIcon,
} from "lucide-react";
import { forwardRef, useState } from "react";

import { cn } from "@notiz/utils";

import { createFolder, moveNoteToFolder } from "~/folders/actions";
import { useFolders } from "~/folders/hooks";
import { useConfigValue } from "~/shared/config";
import {
  type MenuItemDef,
  useNativeContextMenu,
} from "~/shared/hooks/useNativeContextMenu";
import * as main from "~/store/tinybase/store/main";
import { NoteTags } from "~/tags/note-tags";

const Chip = forwardRef<
  HTMLButtonElement,
  { icon: React.ReactNode; children: React.ReactNode; active?: boolean } & Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "children"
  >
>(({ icon, children, active, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    {...props}
    className={cn([
      "bg-muted text-muted-foreground flex h-7 items-center gap-1.5 rounded-md px-2 text-sm",
      "hover:bg-accent hover:text-foreground transition-colors",
      active && "bg-accent text-foreground",
      className,
    ])}
  >
    {icon}
    <span className="max-w-40 truncate">{children}</span>
  </button>
));
Chip.displayName = "Chip";

// Read-only facts about the note, styled like the editable chips.
function InfoChip({
  icon,
  children,
  title,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <span
      title={title}
      className="bg-muted text-foreground/80 flex h-7 items-center gap-1.5 rounded-md px-2 text-sm"
    >
      {icon}
      <span className="max-w-48 truncate">{children}</span>
    </span>
  );
}

function useCreatedDate(sessionId: string) {
  const createdAt = main.UI.useCell(
    "sessions",
    sessionId,
    "created_at",
    main.STORE_ID,
  );
  if (typeof createdAt !== "string" || !createdAt) return null;
  const date = parseISO(createdAt);
  return isValid(date) ? date : null;
}

export const NoteMetaRow = forwardRef<
  HTMLDivElement,
  { sessionId: string; className?: string; style?: React.CSSProperties }
>(function NoteMetaRow({ sessionId, className, style }, ref) {
  const created = useCreatedDate(sessionId);
  const author = (useConfigValue("user_name") as string | undefined)?.trim();
  const folderId =
    (main.UI.useCell("sessions", sessionId, "folder_id", main.STORE_ID) as
      | string
      | undefined) ?? "";

  const folders = useFolders();
  const [naming, setNaming] = useState(false);

  // One step: make the folder and put this note in it, so nothing needs to be
  // moved by hand afterwards.
  const createAndMove = async (rawName: string) => {
    setNaming(false);
    if (!rawName.trim()) return;
    const path = await createFolder(rawName);
    if (path) await moveNoteToFolder(sessionId, path);
  };

  const folderItems: MenuItemDef[] = [
    { id: "folder-new", text: "New folder…", action: () => setNaming(true) },
    { separator: true },
    {
      id: "folder-none",
      text: "No folder",
      disabled: folderId === "",
      action: () => void moveNoteToFolder(sessionId, ""),
    },
    ...folders.slice(0, 30).map(
      (folder): MenuItemDef => ({
        id: `folder-${folder.id}`,
        text: folder.id,
        disabled: folder.id === folderId,
        action: () => void moveNoteToFolder(sessionId, folder.id),
      }),
    ),
  ];
  const showFolderMenu = useNativeContextMenu(folderItems);

  return (
    <div
      ref={ref}
      style={style}
      data-note-meta-row
      data-tauri-drag-region="false"
      // The note area focuses the editor on click; chips keep their own focus.
      onClick={(event) => event.stopPropagation()}
      className={cn([
        "group/meta flex flex-wrap items-center gap-1.5",
        className,
      ])}
    >
      {created && (
        <InfoChip
          title={format(created, "PPpp")}
          icon={<CalendarIcon className="size-3.5" />}
        >
          {format(created, "MMM d, yyyy")}
        </InfoChip>
      )}
      {author && (
        <>
          <span className="text-muted-foreground px-0.5" aria-hidden>
            ·
          </span>
          <InfoChip icon={<UserRoundIcon className="size-3.5" />}>
            {author}
          </InfoChip>
        </>
      )}
      {(created || author) && (
        <span
          aria-hidden
          className={cn([
            "bg-border mx-1 h-4 w-px",
            !folderId && "opacity-0 group-hover/meta:opacity-100",
          ])}
        />
      )}
      {naming ? (
        <NewFolderInput
          onSubmit={(name) => void createAndMove(name)}
          onCancel={() => setNaming(false)}
        />
      ) : (
        <Chip
          aria-label="Choose folder"
          // An empty folder chip only shows while the pointer is on the row.
          className={cn([
            !folderId &&
              "bg-transparent opacity-0 group-hover/meta:opacity-100 focus-visible:opacity-100",
          ])}
          onClick={(e) => void showFolderMenu(e)}
          icon={
            folderId ? (
              <FolderIcon className="size-3.5" />
            ) : (
              <FolderPlusIcon className="size-3.5" />
            )
          }
        >
          {folderId ? (folderId.split("/").pop() ?? folderId) : "Add to folder"}
        </Chip>
      )}
      <NoteTags sessionId={sessionId} />
    </div>
  );
});

function NewFolderInput({
  onSubmit,
  onCancel,
}: {
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState("");

  return (
    <span className="border-primary text-foreground flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm">
      <FolderPlusIcon className="text-muted-foreground size-3.5" />
      <input
        autoFocus
        value={value}
        placeholder="Folder name"
        aria-label="New folder name"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onSubmit(value);
          if (e.key === "Escape") onCancel();
        }}
        onBlur={() => onSubmit(value)}
        className="placeholder:text-muted-foreground w-32 bg-transparent outline-none"
      />
    </span>
  );
}
