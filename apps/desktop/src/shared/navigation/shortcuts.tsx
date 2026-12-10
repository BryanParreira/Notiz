import { Trans, useLingui } from "@lingui/react/macro";
import { type ReactNode, useEffect, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { create } from "zustand";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@notiz/ui/components/ui/dialog";
import { Kbd, KbdGroup } from "@notiz/ui/components/ui/kbd";

import {
  ALL_AREAS,
  findAreaByGoKey,
  goShortcutLabel,
  openArea,
  useAreaLabels,
} from "./areas";
import {
  EMPTY_SEQUENCE,
  isTypingTarget,
  type SequenceState,
  stepSequence,
} from "./key-sequence";

import { openTemplatePicker } from "~/shared/template-picker";

type ShortcutSheetStore = {
  open: boolean;
  setOpen: (open: boolean) => void;
};

export const useShortcutSheet = create<ShortcutSheetStore>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

/**
 * Keyboard layer for the main window: "g" then a letter jumps to an area,
 * "c" then "n" creates a note, "?" or Cmd-/ shows every shortcut.
 * Single keys never fire while you type in a note or a text field.
 */
export function useNavigationShortcuts({
  onNewNote,
}: {
  onNewNote: () => void;
}) {
  const sequenceRef = useRef<SequenceState>(EMPTY_SEQUENCE);
  const onNewNoteRef = useRef(onNewNote);
  onNewNoteRef.current = onNewNote;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.repeat) {
        return;
      }
      if (isTypingTarget(event.target)) {
        sequenceRef.current = EMPTY_SEQUENCE;
        return;
      }
      if (useShortcutSheet.getState().open && event.key !== "?") {
        return;
      }

      const { state, action } = stepSequence(
        sequenceRef.current,
        event,
        Date.now(),
      );
      sequenceRef.current = state;

      if (!action) {
        return;
      }

      if (action.kind === "help") {
        event.preventDefault();
        const sheet = useShortcutSheet.getState();
        sheet.setOpen(!sheet.open);
        return;
      }

      if (action.kind === "go") {
        const area = findAreaByGoKey(action.key);
        if (area) {
          event.preventDefault();
          // Screens with their own single-key shortcuts (Inbox, Tasks) must
          // not also act on the second key of "g h".
          event.stopImmediatePropagation();
          openArea(area);
        }
        return;
      }

      if (action.kind === "create") {
        if (action.key === "n") {
          event.preventDefault();
          event.stopImmediatePropagation();
          onNewNoteRef.current();
        } else if (action.key === "t") {
          event.preventDefault();
          event.stopImmediatePropagation();
          openTemplatePicker();
        }
      }
    };

    // Capture phase, so a finished sequence is handled before any screen's
    // own key handler sees its second key.
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);

  useHotkeys(
    "mod+slash",
    () => {
      const sheet = useShortcutSheet.getState();
      sheet.setOpen(!sheet.open);
    },
    {
      preventDefault: true,
      enableOnFormTags: true,
      enableOnContentEditable: true,
    },
    [],
  );
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <KbdGroup>
      {keys.map((key, index) => (
        <Kbd key={`${key}-${index}`}>{key}</Kbd>
      ))}
    </KbdGroup>
  );
}

function Row({ label, keys }: { label: ReactNode; keys: string[] }) {
  return (
    <li className="flex items-center justify-between gap-4 py-1 text-sm">
      <span className="text-foreground">{label}</span>
      <Keys keys={keys} />
    </li>
  );
}

function Section({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
        {title}
      </h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

export function ShortcutSheet() {
  const { t } = useLingui();
  const open = useShortcutSheet((state) => state.open);
  const setOpen = useShortcutSheet((state) => state.setOpen);
  const labels = useAreaLabels();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[80vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            <Trans>Keyboard shortcuts</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Letter shortcuts work when you are not typing in a note or a
              field.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <Section title={<Trans>Go to</Trans>}>
            {ALL_AREAS.map((area) => (
              <Row
                key={area.id}
                label={labels[area.id]}
                keys={goShortcutLabel(area).split(" ")}
              />
            ))}
          </Section>
          <div className="flex flex-col gap-6">
            <Section title={<Trans>Lists</Trans>}>
              <Row label={t`Move down or up`} keys={["J", "K"]} />
              <Row label={t`Tasks: mark done`} keys={["X"]} />
              <Row label={t`Tasks: set priority`} keys={["1–4"]} />
              <Row label={t`Home: done, snooze, undo`} keys={["E", "S", "Z"]} />
              <Row label={t`Inbox: snooze`} keys={["H"]} />
              <Row label={t`Inbox: move sender to Noise`} keys={["M"]} />
              <Row label={t`Inbox: switch lane`} keys={["[", "]"]} />
            </Section>
            <Section title={<Trans>Create</Trans>}>
              <Row label={t`New note`} keys={["C", "N"]} />
              <Row label={t`New note from a template`} keys={["C", "T"]} />
              <Row label={t`New note from a template`} keys={["⌘", "N"]} />
              <Row label={t`New tab`} keys={["⌘", "T"]} />
            </Section>
            <Section title={<Trans>Find</Trans>}>
              <Row label={t`Command menu`} keys={["⌘", "K"]} />
              <Row label={t`Keyboard shortcuts`} keys={["?"]} />
              <Row label={t`Keyboard shortcuts`} keys={["⌘", "/"]} />
            </Section>
            <Section title={<Trans>Tabs</Trans>}>
              <Row label={t`Close tab`} keys={["⌘", "W"]} />
              <Row label={t`Reopen closed tab`} keys={["⌘", "⇧", "T"]} />
              <Row label={t`Previous or next tab`} keys={["⌘", "⌥", "←/→"]} />
              <Row label={t`Jump to tab 1 to 9`} keys={["⌘", "1–9"]} />
              <Row label={t`Split view`} keys={["⌘", "\\"]} />
              <Row label={t`Settings`} keys={["⌘", "⇧", ","]} />
            </Section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
