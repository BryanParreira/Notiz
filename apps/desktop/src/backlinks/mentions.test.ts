import { describe, expect, it } from "vitest";

import {
  collectMentionIdsFromDoc,
  collectMentionIdsFromText,
} from "./mentions";

const doc = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Met " },
        {
          type: "mention-@",
          attrs: { id: "person-1", type: "human", label: "Ada" },
        },
        { type: "text", text: " about " },
        {
          type: "mention-@",
          attrs: { id: "note-2", type: "session", label: "Plan" },
        },
      ],
    },
  ],
};

describe("mention ids", () => {
  it("walks an editor document", () => {
    expect([...collectMentionIdsFromDoc(doc)].sort()).toEqual([
      "note-2",
      "person-1",
    ]);
  });

  it("reads JSON text and Markdown text", () => {
    expect([...collectMentionIdsFromText(JSON.stringify(doc))].sort()).toEqual([
      "note-2",
      "person-1",
    ]);
    const markdown =
      'Met <mention data-id="person-1" data-type="human" data-label="Ada"></mention> and <mention data-id="org-9" data-type="organization" data-label="Acme"></mention>.';
    expect([...collectMentionIdsFromText(markdown)].sort()).toEqual([
      "org-9",
      "person-1",
    ]);
  });

  it("returns nothing for empty or plain text", () => {
    expect(collectMentionIdsFromText("").size).toBe(0);
    expect(collectMentionIdsFromText("{not json").size).toBe(0);
    expect(collectMentionIdsFromText("hello @ada").size).toBe(0);
  });
});
