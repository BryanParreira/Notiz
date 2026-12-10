import { Trans, useLingui } from "@lingui/react/macro";
import { Link2Icon } from "lucide-react";

import { useBacklinks } from "~/backlinks/use-backlinks";
import { useTabs } from "~/store/zustand/tabs";

// Mentions are stored inline in each note's body, so a note links here when
// its body has an @mention of this note. Notes not opened yet are read from
// disk once, so the list is complete, not just the notes in memory.
export function Backlinks({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  const openNew = useTabs((state) => state.openNew);
  const linking = useBacklinks(sessionId);

  if (linking.length === 0) return null;

  return (
    <section
      data-note-backlinks
      className="border-border/60 mt-10 border-t pt-4"
    >
      <h3 className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium tracking-wide uppercase">
        <Link2Icon size={12} />
        <Trans>Linked from</Trans>
        <span className="tabular-nums">{linking.length}</span>
      </h3>
      <ul className="flex flex-col gap-0.5">
        {linking.map((note) => (
          <li key={note.id}>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                openNew({ type: "sessions", id: note.id });
              }}
              className="text-muted-foreground hover:text-foreground hover:bg-accent/50 w-full truncate rounded-md px-2 py-1 text-left text-sm transition-colors"
            >
              {note.title || t`Untitled`}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
