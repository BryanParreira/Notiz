import { Trans } from "@lingui/react/macro";
import { UsersIcon } from "lucide-react";

import { StandardTabWrapper } from "~/shared/main";
import { useTabs } from "~/store/zustand/tabs";

/** Shown for contact tabs left over from before Contacts was removed. */
export function RemovedContactsTab() {
  const openCurrent = useTabs((state) => state.openCurrent);
  return (
    <StandardTabWrapper>
      <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-sm">
        <UsersIcon className="size-6 opacity-60" />
        <p className="max-w-sm">
          <Trans>
            Contacts are no longer part of Notiz. People you mentioned in notes
            stay in those notes.
          </Trans>
        </p>
        <button
          type="button"
          onClick={() => openCurrent({ type: "empty" })}
          className="border-border hover:bg-accent hover:text-foreground rounded-full border px-4 py-1.5 transition-colors"
        >
          <Trans>Go to Home</Trans>
        </button>
      </div>
    </StandardTabWrapper>
  );
}
