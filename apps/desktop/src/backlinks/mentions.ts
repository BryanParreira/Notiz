/**
 * Finds the ids that a note mentions with "@". A note's text is either the
 * editor's JSON document (in memory) or Markdown, where a mention is written as
 * <mention data-id="..." data-type="..." data-label="..."></mention>.
 */

const MARKDOWN_MENTION = /<mention\s+data-id="([^"]+)"/g;
const MENTION_NODE_TYPES = new Set(["mention-@", "mention"]);

export function collectMentionIdsFromDoc(
  node: unknown,
  out: Set<string> = new Set(),
): Set<string> {
  if (!node || typeof node !== "object") {
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      collectMentionIdsFromDoc(child, out);
    }
    return out;
  }

  const record = node as {
    type?: unknown;
    attrs?: { id?: unknown };
    content?: unknown;
  };
  if (
    typeof record.type === "string" &&
    MENTION_NODE_TYPES.has(record.type) &&
    typeof record.attrs?.id === "string" &&
    record.attrs.id
  ) {
    out.add(record.attrs.id);
  }
  if (record.content) {
    collectMentionIdsFromDoc(record.content, out);
  }
  return out;
}

export function collectMentionIdsFromText(text: string): Set<string> {
  const out = new Set<string>();
  const trimmed = text.trim();
  if (!trimmed) {
    return out;
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return collectMentionIdsFromDoc(JSON.parse(trimmed), out);
    } catch {
      // Not JSON after all; fall through to the Markdown form.
    }
  }

  MARKDOWN_MENTION.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MARKDOWN_MENTION.exec(trimmed))) {
    out.add(match[1]);
  }
  return out;
}
