import type { Preset } from "../range";

type ShortcutPreset = Exclude<Preset, "custom">;

/**
 * One-letter keys that switch the date range, shown next to each preset in the range menu. Letters
 * follow the words where they can (D for today, W for week, T for thirty days, L for last year).
 */
export const RANGE_KEYS: Readonly<Partial<Record<ShortcutPreset, string>>> = {
  "24h": "H",
  today: "D",
  yesterday: "E",
  "7d": "W",
  "30d": "T",
  "90d": "Q",
  "12m": "L",
};

const BY_KEY = new Map(Object.entries(RANGE_KEYS).map(([preset, key]) => [key!.toLowerCase(), preset as ShortcutPreset]));

export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  isComposing: boolean;
}

type TargetLike = { tagName?: string; isContentEditable?: boolean } | null;

/** True while the person is typing: a shortcut never steals a letter from a field. */
export function isTyping(target: TargetLike): boolean {
  const tag = target?.tagName?.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(target?.isContentEditable);
}

/** The preset a key press asks for, or null. Shift is allowed (caps), other modifiers are left to the browser. */
export function presetForKey(e: KeyPress, target: TargetLike): ShortcutPreset | null {
  if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || isTyping(target)) return null;
  return BY_KEY.get(e.key.toLowerCase()) ?? null;
}
