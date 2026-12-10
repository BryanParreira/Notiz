import { Trans, useLingui } from "@lingui/react/macro";
import { CornerDownLeftIcon, ListTodoIcon, PenLineIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";

import { captureLine, TASK_PREFIX } from "./capture";

import { showTransientToast } from "~/sidebar/toast/transient";
import * as main from "~/store/tinybase/store/main";
import { parseQuickTask } from "~/tasks-hub/quick-parse";

/**
 * One box for anything on your mind. Lines go into today's capture note;
 * lines starting with [] become tasks, with dates like "fri" read.
 */
export function QuickCapture() {
  const { t } = useLingui();
  const store = main.UI.useStore(main.STORE_ID);
  const indexes = main.UI.useIndexes(main.STORE_ID);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isTask = TASK_PREFIX.test(value);
  const parsed = useMemo(
    () => (isTask ? parseQuickTask(value.replace(TASK_PREFIX, "")) : null),
    [value, isTask],
  );

  const submit = async () => {
    const text = value.trim();
    if (!store || !text || busy) return;
    setBusy(true);
    try {
      const saved = await captureLine(store as main.Store, indexes, text);
      if (!saved) return;
      showTransientToast({
        description:
          saved === "task" ? t`Task added` : t`Saved to today's note`,
      });
      setValue("");
    } catch (error) {
      console.error("[home] capture failed", error);
      showTransientToast({
        description: t`Could not save. Try again.`,
        variant: "error",
      });
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <form
      data-tauri-drag-region="false"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="border-border bg-card focus-within:border-foreground/25 flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-xs transition-colors"
    >
      {isTask ? (
        <ListTodoIcon size={17} className="text-primary shrink-0" />
      ) : (
        <PenLineIcon size={17} className="text-muted-foreground shrink-0" />
      )}
      <input
        ref={inputRef}
        value={value}
        disabled={busy}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t`Capture a thought… start with [] to make it a task`}
        aria-label={t`Quick capture`}
        className="placeholder:text-muted-foreground/70 min-w-0 flex-1 bg-transparent text-[15px] outline-hidden"
      />
      {value.trim() && (
        <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
          {parsed?.due && <span className="tabular-nums">{parsed.due}</span>}
          {isTask ? <Trans>New task</Trans> : <Trans>Today's note</Trans>}
          <CornerDownLeftIcon size={12} />
        </span>
      )}
    </form>
  );
}
