import { useMemo, useRef } from "react";

import type { JSONContent } from "@notiz/editor/note";
import type { SnippetConfig } from "@notiz/editor/widgets";

import {
  BUILT_IN_TEMPLATES,
  type NoteTemplate,
  templateContent,
  useCustomTemplates,
} from "~/shared/note-templates";

/**
 * Snippets are your templates, inserted where the cursor is by typing ";".
 * Your own templates come first, then the built-in ones.
 */
export function useSnippetConfig(): SnippetConfig {
  const custom = useCustomTemplates();
  const templatesRef = useRef<NoteTemplate[]>([]);
  templatesRef.current = [...custom, ...BUILT_IN_TEMPLATES];

  return useMemo<SnippetConfig>(
    () => ({
      trigger: ";",
      items: () =>
        templatesRef.current.map((template) => ({
          id: template.id,
          label: template.title,
          description: template.custom ? "Your template" : template.description,
        })),
      content: (id) => {
        const template = templatesRef.current.find((item) => item.id === id);
        return template ? (templateContent(template) as JSONContent[]) : [];
      },
    }),
    [],
  );
}
