/**
 * Pure logic for two-key shortcuts such as "g h" (go to Home) and "c n"
 * (create a note). Kept free of React and the DOM so it can be unit tested.
 */

export const SEQUENCE_TIMEOUT_MS = 1200;

export type SequenceAction =
  | { kind: "go"; key: string }
  | { kind: "create"; key: string }
  | { kind: "help" };

export type SequenceState = {
  prefix: "g" | "c" | null;
  at: number;
};

export const EMPTY_SEQUENCE: SequenceState = { prefix: null, at: 0 };

export type KeyInput = {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
};

/**
 * Feeds one key press into the sequence. Returns the next state and the
 * action to run, if the press completed a shortcut.
 */
export function stepSequence(
  state: SequenceState,
  input: KeyInput,
  now: number,
): { state: SequenceState; action: SequenceAction | null } {
  if (input.metaKey || input.ctrlKey || input.altKey) {
    return { state: EMPTY_SEQUENCE, action: null };
  }

  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  const live = state.prefix !== null && now - state.at <= SEQUENCE_TIMEOUT_MS;

  if (live && state.prefix === "g") {
    return { state: EMPTY_SEQUENCE, action: { kind: "go", key } };
  }

  if (live && state.prefix === "c") {
    return { state: EMPTY_SEQUENCE, action: { kind: "create", key } };
  }

  if (input.key === "?") {
    return { state: EMPTY_SEQUENCE, action: { kind: "help" } };
  }

  if (key === "g" || key === "c") {
    return { state: { prefix: key, at: now }, action: null };
  }

  return { state: EMPTY_SEQUENCE, action: null };
}

/** True when the key press is meant for a text field, not a shortcut. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return false;
  }

  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }

  return (
    target.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], [role="combobox"]',
    ) !== null
  );
}
