import { useLingui } from "@lingui/react/macro";
import { HashIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { cn } from "@notiz/utils";

import {
  addTagToSession,
  normalizeTagName,
  removeTagFromSession,
} from "./actions";
import { useAllTags, useSessionTagNames, useTagFilter } from "./hooks";

import { runAutomations } from "~/automations/engine";
import * as main from "~/store/tinybase/store/main";
import { useTabs } from "~/store/zustand/tabs";

/** Tag chips under a note's title, plus a chip to add one. */
export function NoteTags({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  const store = main.UI.useStore(main.STORE_ID);
  const tags = useSessionTagNames(sessionId);
  const allTags = useAllTags();
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState("");
  const listId = useId();
  const openNew = useTabs((state) => state.openNew);
  const setTagFilter = useTagFilter((state) => state.setTag);

  const commit = () => {
    if (store && value.trim()) {
      const isNew = !tags.includes(normalizeTagName(value));
      const name = addTagToSession(store, sessionId, value);
      if (name && isNew) {
        runAutomations(store, { kind: "tag_added", sessionId, tag: name });
      }
    }
    setValue("");
    setAdding(false);
  };

  const showTag = (name: string) => {
    setTagFilter(name);
    openNew({ type: "folders", id: null });
  };

  return (
    <>
      {tags.map((name) => (
        <span
          key={name}
          data-note-tag={name}
          className="bg-muted text-muted-foreground flex h-7 items-center rounded-md text-sm"
        >
          <button
            type="button"
            title={t`Show notes tagged ${name}`}
            onClick={() => showTag(name)}
            className="hover:text-foreground flex items-center gap-1 pr-1 pl-2 transition-colors"
          >
            <HashIcon className="size-3" />
            <span className="max-w-32 truncate">{name}</span>
          </button>
          <button
            type="button"
            aria-label={t`Remove tag ${name}`}
            onClick={() =>
              store && removeTagFromSession(store, sessionId, name)
            }
            className="hover:text-foreground rounded-md pr-1.5 pl-0.5 transition-colors"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      ))}
      {adding ? (
        <span className="border-primary text-foreground flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm">
          <HashIcon className="text-muted-foreground size-3.5" />
          <input
            autoFocus
            list={listId}
            value={value}
            placeholder={t`Tag name`}
            aria-label={t`New tag`}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                commit();
              }
              if (event.key === "Escape") {
                setValue("");
                setAdding(false);
              }
            }}
            onBlur={commit}
            className="placeholder:text-muted-foreground w-28 bg-transparent outline-none"
          />
          <datalist id={listId}>
            {allTags
              .filter((tag) => !tags.includes(tag.name))
              .slice(0, 50)
              .map((tag) => (
                <option key={tag.name} value={tag.name} />
              ))}
          </datalist>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className={cn([
            "text-muted-foreground flex h-7 items-center gap-1.5 rounded-md px-2 text-sm",
            // Shown on hover of the note's chip row, so a note without tags
            // reads like a clean document.
            "opacity-0 group-hover/meta:opacity-100 focus-visible:opacity-100",
            "hover:bg-accent hover:text-foreground transition-colors",
          ])}
        >
          <HashIcon className="size-3.5" />
          <span>{tags.length === 0 ? t`Add tag` : t`Tag`}</span>
        </button>
      )}
    </>
  );
}
