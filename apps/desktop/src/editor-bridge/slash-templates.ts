import { LayoutTemplateIcon } from "lucide-react";
import { useMemo } from "react";

import {
  replaceSlashBlock,
  type SlashCommandItem,
} from "@notiz/editor/widgets";

import {
  BUILT_IN_TEMPLATES,
  templateContent,
  useCustomTemplates,
} from "~/shared/note-templates";
import {
  openTemplatePickerForNote,
  templateIcon,
} from "~/shared/template-picker";

// Shown in the "/" menu before anything is typed; the rest appear on search.
const SUGGESTED = new Set(["meeting", "checklist", "project", "journal"]);

/** "/" menu entries that drop a template in where the slash was typed. */
export function useTemplateSlashCommands(
  sessionId: string,
): SlashCommandItem[] {
  const custom = useCustomTemplates();

  return useMemo(() => {
    const templates = [...custom, ...BUILT_IN_TEMPLATES];
    const items: SlashCommandItem[] = templates.map((template) => ({
      id: `template-${template.id}`,
      group: "Templates",
      label: template.title,
      description: template.custom ? "Your template" : "Template",
      icon: templateIcon(template),
      keywords: ["template", ...template.title.toLowerCase().split(/\s+/)],
      searchOnly: !SUGGESTED.has(template.id) && !template.custom,
      action(view, from, to) {
        const nodes = templateContent(template).map((node) =>
          view.state.schema.nodeFromJSON(node),
        );
        if (nodes.length > 0) replaceSlashBlock(view, from, to, nodes);
      },
    }));
    items.push({
      id: "template-browse",
      group: "Templates",
      label: "Browse templates…",
      description: "See every template",
      icon: LayoutTemplateIcon,
      keywords: ["template", "browse", "all", "gallery"],
      action(view, from, to) {
        view.dispatch(view.state.tr.delete(from, to));
        openTemplatePickerForNote(sessionId);
      },
    });
    return items;
  }, [custom, sessionId]);
}
