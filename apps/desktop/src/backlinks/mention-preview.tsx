import { useLingui } from "@lingui/react/macro";
import { format, parseISO } from "date-fns";
import { type ReactNode, useCallback } from "react";

import {
  type MentionPreview,
  MentionPreviewProvider,
} from "@notiz/editor/mention-preview";

import { extractPlainText } from "~/search/contexts/engine/utils";
import * as main from "~/store/tinybase/store/main";

const BODY_MAX_LENGTH = 220;

function formatDate(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const date = parseISO(value);
  return Number.isNaN(date.getTime())
    ? undefined
    : format(date, "EEE, MMM d, yyyy");
}

/** Gives @mention pills in notes a hover card with the item's current details. */
export function AppMentionPreviewProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { t } = useLingui();
  const store = main.UI.useStore(main.STORE_ID) as main.Store | undefined;

  const resolve = useCallback(
    (type: string, id: string): MentionPreview | null => {
      if (!store || !id) return null;

      if (type === "session") {
        if (!store.hasRow("sessions", id)) {
          return {
            title: t`Note not found`,
            subtitle: t`It may have been deleted.`,
          };
        }
        const title = store.getCell("sessions", id, "title");
        const raw = store.getCell("sessions", id, "raw_md");
        const body =
          typeof raw === "string" && raw
            ? extractPlainText(raw).trim().slice(0, BODY_MAX_LENGTH)
            : undefined;
        return {
          title: (typeof title === "string" && title) || t`Untitled`,
          subtitle: formatDate(store.getCell("sessions", id, "created_at")),
          body: body || undefined,
        };
      }

      if (type === "human") {
        if (!store.hasRow("humans", id)) return null;
        const name = store.getCell("humans", id, "name");
        const job = store.getCell("humans", id, "job_title");
        const email = store.getCell("humans", id, "email");
        const orgId = store.getCell("humans", id, "org_id");
        const orgName =
          typeof orgId === "string" && orgId
            ? store.getCell("organizations", orgId, "name")
            : undefined;
        const subtitle = [job, orgName]
          .filter((part): part is string => typeof part === "string" && !!part)
          .join(" · ");
        return {
          title: (typeof name === "string" && name) || t`Unnamed person`,
          subtitle: subtitle || undefined,
          body: typeof email === "string" && email ? email : undefined,
        };
      }

      if (type === "task") {
        if (!store.hasRow("tasks", id)) {
          return {
            title: t`Task not found`,
            subtitle: t`It may have been deleted.`,
          };
        }
        const text = store.getCell("tasks", id, "text_preview");
        const status = store.getCell("tasks", id, "status");
        const due = store.getCell("tasks", id, "due_date");
        const source = store.getCell("tasks", id, "source_id");
        const noteTitle =
          typeof source === "string"
            ? store.getCell("sessions", source, "title")
            : undefined;
        const parts = [
          status === "done"
            ? t`Done`
            : status === "in_progress"
              ? t`In progress`
              : t`To do`,
          formatDate(due) ? t`due ${formatDate(due)}` : undefined,
        ].filter(Boolean);
        return {
          title: (typeof text === "string" && text) || t`Task`,
          subtitle: parts.join(" · "),
          body:
            typeof noteTitle === "string" && noteTitle
              ? t`In ${noteTitle}`
              : undefined,
        };
      }

      if (type === "event") {
        if (!store.hasRow("events", id)) return null;
        const title = store.getCell("events", id, "title");
        const start = store.getCell("events", id, "started_at");
        const location = store.getCell("events", id, "location");
        const startDate =
          typeof start === "string" && start ? parseISO(start) : null;
        return {
          title: (typeof title === "string" && title) || t`Event`,
          subtitle:
            startDate && !Number.isNaN(startDate.getTime())
              ? format(startDate, "EEE, MMM d, yyyy · h:mm a")
              : undefined,
          body: typeof location === "string" && location ? location : undefined,
        };
      }

      if (type === "date") {
        const subtitle = formatDate(id);
        return subtitle
          ? { title: subtitle, subtitle: t`Open this day` }
          : null;
      }

      if (type === "organization") {
        if (!store.hasRow("organizations", id)) return null;
        const name = store.getCell("organizations", id, "name");
        const people = store
          .getRowIds("humans")
          .filter(
            (humanId) => store.getCell("humans", humanId, "org_id") === id,
          ).length;
        return {
          title: (typeof name === "string" && name) || t`Unnamed company`,
          subtitle: t`${people} people`,
        };
      }

      return null;
    },
    [store, t],
  );

  return (
    <MentionPreviewProvider resolve={resolve}>
      {children}
    </MentionPreviewProvider>
  );
}
