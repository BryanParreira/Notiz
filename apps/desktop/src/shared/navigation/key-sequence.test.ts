import { describe, expect, it } from "vitest";

import {
  EMPTY_SEQUENCE,
  isTypingTarget,
  SEQUENCE_TIMEOUT_MS,
  stepSequence,
} from "./key-sequence";

const press = (
  key: string,
  mods: Partial<Record<"metaKey" | "ctrlKey" | "altKey", boolean>> = {},
) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  ...mods,
});

describe("stepSequence", () => {
  it("runs a go action for g then a letter", () => {
    const first = stepSequence(EMPTY_SEQUENCE, press("g"), 1000);
    expect(first.action).toBeNull();
    expect(first.state.prefix).toBe("g");

    const second = stepSequence(first.state, press("I"), 1200);
    expect(second.action).toEqual({ kind: "go", key: "i" });
    expect(second.state).toEqual(EMPTY_SEQUENCE);
  });

  it("runs a create action for c then n", () => {
    const first = stepSequence(EMPTY_SEQUENCE, press("c"), 0);
    const second = stepSequence(first.state, press("n"), 10);
    expect(second.action).toEqual({ kind: "create", key: "n" });
  });

  it("forgets the prefix after the timeout", () => {
    const first = stepSequence(EMPTY_SEQUENCE, press("g"), 0);
    const late = stepSequence(first.state, press("h"), SEQUENCE_TIMEOUT_MS + 1);
    expect(late.action).toBeNull();
  });

  it("opens help on ? and ignores keys with modifiers", () => {
    expect(stepSequence(EMPTY_SEQUENCE, press("?"), 0).action).toEqual({
      kind: "help",
    });
    const withMeta = stepSequence(
      EMPTY_SEQUENCE,
      press("g", { metaKey: true }),
      0,
    );
    expect(withMeta.state).toEqual(EMPTY_SEQUENCE);
    expect(withMeta.action).toBeNull();
  });

  it("does nothing for unrelated keys", () => {
    expect(stepSequence(EMPTY_SEQUENCE, press("x"), 0)).toEqual({
      state: EMPTY_SEQUENCE,
      action: null,
    });
  });
});

describe("isTypingTarget", () => {
  it("treats inputs, textareas and contenteditable as typing", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const editor = document.createElement("div");
    editor.setAttribute("contenteditable", "true");
    const inner = document.createElement("p");
    editor.appendChild(inner);
    document.body.append(input, textarea, editor);

    expect(isTypingTarget(input)).toBe(true);
    expect(isTypingTarget(textarea)).toBe(true);
    expect(isTypingTarget(inner)).toBe(true);
    expect(isTypingTarget(document.body)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
