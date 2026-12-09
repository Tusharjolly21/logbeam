/**
 * Which device last moved focus: the pointer (mouse, pen, touch) or the keyboard.
 *
 * Browsers decide `:focus-visible` with a heuristic that misfires for us: click a sidebar row, then
 * press any key (a screenshot shortcut, Cmd+R, Shift) and Chrome starts drawing the keyboard ring
 * on the row you clicked. We track the real source instead and write it to `<html data-focus-source>`;
 * globals.css hides focus rings while it says "pointer". Keys that move focus or act on the focused
 * element switch it back to "keyboard", so keyboard users always see where they are.
 */

export type FocusSource = "pointer" | "keyboard";

export const FOCUS_SOURCE_ATTR = "focusSource"; // dataset key: data-focus-source

/** Keys that move focus or act on the focused element. Modifiers and shortcuts are left out. */
const NAVIGATION_KEYS = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown", "Enter", " ", "Escape"]);

type KeyLike = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey">;

/** True when a key press means the person is now steering with the keyboard. */
export function isNavigationKey(e: KeyLike): boolean {
  // Cmd/Ctrl/Alt chords are shortcuts (copy, reload, screenshot, Cmd+K), not focus moves.
  if (e.metaKey || e.ctrlKey || e.altKey) return false;
  return NAVIGATION_KEYS.has(e.key);
}

/** The source after an input event, or null when the event says nothing new. */
export function nextFocusSource(e: { type: string } & Partial<KeyLike>): FocusSource | null {
  if (e.type === "pointerdown") return "pointer";
  if (e.type === "keydown") return isNavigationKey(e as KeyLike) ? "keyboard" : null;
  return null;
}

/**
 * Starts tracking on `target` (the document) and writes the source to `root.dataset`.
 * Listens in the capture phase so a handler that stops propagation can't hide the event.
 * Returns a function that stops tracking.
 */
export function trackFocusSource(target: Pick<EventTarget, "addEventListener" | "removeEventListener">, root: { dataset: DOMStringMap }): () => void {
  const onEvent = (e: Event) => {
    const next = nextFocusSource(e as Event & Partial<KeyLike>);
    if (next && root.dataset[FOCUS_SOURCE_ATTR] !== next) root.dataset[FOCUS_SOURCE_ATTR] = next;
  };
  const opts = { capture: true, passive: true } as const;
  target.addEventListener("pointerdown", onEvent, opts);
  target.addEventListener("keydown", onEvent, opts);
  return () => {
    target.removeEventListener("pointerdown", onEvent, opts);
    target.removeEventListener("keydown", onEvent, opts);
  };
}
