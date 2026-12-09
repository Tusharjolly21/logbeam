/**
 * Escape as "go back one step", shared by every view that narrows or covers the page.
 *
 * Several things on one page can want Escape at once: a drawer over a filtered overview, or a
 * detail page with a filter on it. Each registers a handler with a layer; one keydown listener runs
 * only the top one (highest layer, then the newest), so a press closes the drawer first and the
 * next press clears the filters. Menus, selects and dialogs keep their own Escape: while one is
 * open, or while focus is in a text field, the press is left to them.
 */

/** What a handler steps back from, lowest first: a detail page, then filters, then a drawer over them. */
export const ESCAPE_LAYERS = ["page", "view", "drawer"] as const;
export type EscapeLayer = (typeof ESCAPE_LAYERS)[number];

interface Entry {
  layer: EscapeLayer;
  run: () => void;
  order: number;
}

/**
 * Open popups that close on Escape themselves: dropdown menus (`<details data-menu>`), listboxes and
 * menus behind an `aria-haspopup` button, the mobile sidebar sheet, and modal dialogs. Disclosures
 * (an open "Notes" section) are not popups and do not count.
 */
export const OWN_ESCAPE_SELECTOR = 'details[data-menu][open], [aria-haspopup][aria-expanded="true"], [aria-modal="true"]';

type TargetLike = { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null;

/** True when Escape belongs to the focused element (typing in a field, scrubbing a chart). */
export function targetOwnsEscape(target: TargetLike): boolean {
  if (!target) return false;
  const tag = target.tagName?.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return true;
  return Boolean(target.closest?.("[data-own-escape]"));
}

export interface EscapeStack {
  /** Adds a handler; returns the function that removes it. */
  register(layer: EscapeLayer, run: () => void): () => void;
  /** Runs the top handler. False when nothing is registered. */
  handle(): boolean;
  /** The layer of the handler a press would run, for tests and hints. */
  top(): EscapeLayer | null;
}

export function createEscapeStack(): EscapeStack {
  let entries: Entry[] = [];
  let counter = 0;
  const top = () => {
    let best: Entry | null = null;
    for (const e of entries) {
      const rank = ESCAPE_LAYERS.indexOf(e.layer);
      const bestRank = best ? ESCAPE_LAYERS.indexOf(best.layer) : -1;
      if (!best || rank > bestRank || (rank === bestRank && e.order > best.order)) best = e;
    }
    return best;
  };
  return {
    register(layer, run) {
      const entry = { layer, run, order: counter++ };
      entries.push(entry);
      return () => {
        entries = entries.filter((e) => e !== entry);
      };
    },
    handle() {
      const entry = top();
      if (!entry) return false;
      entry.run();
      return true;
    },
    top: () => top()?.layer ?? null,
  };
}

type KeyEventLike = Pick<KeyboardEvent, "key" | "defaultPrevented" | "isComposing" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "preventDefault"> & { target: EventTarget | null };

/**
 * Listens for Escape on `target` (the document) in the capture phase, so the check for an open
 * menu sees it before the menu's own listener closes it. Returns a function that stops listening.
 */
export function listenForEscape(
  stack: EscapeStack,
  target: Pick<EventTarget, "addEventListener" | "removeEventListener">,
  ownsEscape: () => boolean,
): () => void {
  const onKey = (event: Event) => {
    const e = event as unknown as KeyEventLike;
    if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (targetOwnsEscape(e.target as TargetLike) || ownsEscape()) return;
    if (stack.handle()) e.preventDefault();
  };
  target.addEventListener("keydown", onKey, { capture: true });
  return () => target.removeEventListener("keydown", onKey, { capture: true });
}

let shared: { stack: EscapeStack; stop: () => void; users: number } | null = null;

/**
 * Registers `run` on the page's one shared stack, starting the document listener with the first
 * handler and stopping it with the last. Browser only.
 */
export function onEscape(layer: EscapeLayer, run: () => void): () => void {
  if (!shared) {
    const stack = createEscapeStack();
    const stop = listenForEscape(stack, document, () => document.querySelector(OWN_ESCAPE_SELECTOR) !== null);
    shared = { stack, stop, users: 0 };
  }
  const current = shared;
  current.users++;
  const remove = current.stack.register(layer, run);
  return () => {
    remove();
    current.users--;
    if (current.users === 0 && shared === current) {
      current.stop();
      shared = null;
    }
  };
}
