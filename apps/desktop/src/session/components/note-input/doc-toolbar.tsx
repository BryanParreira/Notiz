import { useLingui } from "@lingui/react/macro";
import {
  ChevronDownIcon,
  CodeSquareIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  ListChecksIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  PilcrowIcon,
  PlusIcon,
  QuoteIcon,
  SearchIcon,
  Table2Icon,
} from "lucide-react";
import type { EditorView } from "prosemirror-view";

import {
  insertBlock,
  setTextStyle,
  type TextStyle,
  toggleList,
  toggleQuote,
} from "@notiz/editor/widgets";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@notiz/ui/components/ui/dropdown-menu";
import { cn } from "@notiz/utils";

const button =
  "text-muted-foreground hover:bg-accent hover:text-foreground flex h-8 items-center gap-0.5 rounded-lg px-2 transition-colors";

function Menu({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className={button}
        >
          {icon}
          <ChevronDownIcon size={12} className="opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="top"
        align="center"
        sideOffset={8}
        className="w-48"
        // Keep the editor's selection, so the action applies where the
        // cursor was.
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Item({
  icon,
  label,
  onSelect,
}: {
  icon: React.ReactNode;
  label: string;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="gap-2.5">
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </DropdownMenuItem>
  );
}

/**
 * The note's toolbar, floating at the bottom of the page: text style, lists,
 * blocks to insert, and find. Marks (bold, code) live in the selection
 * toolbar.
 */
export function DocToolbar({
  view,
  onFind,
}: {
  view: EditorView | null;
  onFind?: () => void;
}) {
  const { t } = useLingui();
  if (!view) return null;

  const style = (level: TextStyle) => () => setTextStyle(view, level);

  return (
    <div
      role="toolbar"
      aria-label={t`Formatting`}
      data-tauri-drag-region="false"
      onMouseDown={(event) => event.preventDefault()}
      className={cn([
        "border-border bg-popover/95 absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0.5 rounded-2xl border p-1 backdrop-blur-sm",
        "shadow-[0_2px_8px_rgba(0,0,0,0.08),0_18px_42px_-16px_rgba(0,0,0,0.34)]",
      ])}
    >
      <button
        type="button"
        aria-label={t`Insert table`}
        title={t`Insert table`}
        onClick={() => insertBlock(view, "table")}
        className={button}
      >
        <Table2Icon size={17} />
      </button>
      <Menu label={t`Text style`} icon={<Heading2Icon size={17} />}>
        <Item
          icon={<PilcrowIcon size={15} />}
          label={t`Text`}
          onSelect={style(0)}
        />
        <Item
          icon={<Heading1Icon size={15} />}
          label={t`Heading 1`}
          onSelect={style(1)}
        />
        <Item
          icon={<Heading2Icon size={15} />}
          label={t`Heading 2`}
          onSelect={style(2)}
        />
        <Item
          icon={<Heading3Icon size={15} />}
          label={t`Heading 3`}
          onSelect={style(3)}
        />
      </Menu>
      <Menu label={t`Lists`} icon={<ListIcon size={17} />}>
        <Item
          icon={<ListIcon size={15} />}
          label={t`Bullet list`}
          onSelect={() => toggleList(view, "bullet")}
        />
        <Item
          icon={<ListOrderedIcon size={15} />}
          label={t`Numbered list`}
          onSelect={() => toggleList(view, "ordered")}
        />
        <Item
          icon={<ListChecksIcon size={15} />}
          label={t`Checklist`}
          onSelect={() => insertBlock(view, "checklist")}
        />
      </Menu>
      <Menu label={t`Insert`} icon={<PlusIcon size={17} />}>
        <Item
          icon={<Table2Icon size={15} />}
          label={t`Table`}
          onSelect={() => insertBlock(view, "table")}
        />
        <Item
          icon={<ListChecksIcon size={15} />}
          label={t`Checklist`}
          onSelect={() => insertBlock(view, "checklist")}
        />
        <Item
          icon={<QuoteIcon size={15} />}
          label={t`Quote`}
          onSelect={() => toggleQuote(view)}
        />
        <Item
          icon={<CodeSquareIcon size={15} />}
          label={t`Code block`}
          onSelect={() => insertBlock(view, "codeBlock")}
        />
        <Item
          icon={<MinusIcon size={15} />}
          label={t`Divider`}
          onSelect={() => insertBlock(view, "divider")}
        />
      </Menu>
      {onFind && (
        <>
          <span className="bg-border mx-1 h-5 w-px" aria-hidden />
          <button
            type="button"
            aria-label={t`Find in note`}
            title={t`Find in note`}
            onClick={onFind}
            className={button}
          >
            <SearchIcon size={16} />
          </button>
        </>
      )}
    </div>
  );
}
