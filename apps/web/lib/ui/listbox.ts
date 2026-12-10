/** Keyboard logic of a listbox (components/select.tsx), kept free of React so it can be tested alone. */

export interface ListOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/** The next enabled option from `from` in `step` direction, wrapping round. -1 when none is enabled. */
export function stepIndex(options: readonly ListOption[], from: number, step: 1 | -1): number {
  const n = options.length;
  for (let i = 1; i <= n; i++) {
    const at = (((from + step * i) % n) + n) % n;
    if (!options[at]?.disabled) return at;
  }
  return -1;
}

/** The first or last enabled option. */
export function edgeIndex(options: readonly ListOption[], edge: "first" | "last"): number {
  return edge === "first" ? stepIndex(options, -1, 1) : stepIndex(options, options.length, -1);
}

/**
 * Type-to-jump: the next enabled option after `from` whose label starts with `typed` (case
 * ignored). Typing the same letter again cycles through the options that start with it.
 */
export function matchIndex(options: readonly ListOption[], typed: string, from: number): number {
  const q = typed.toLowerCase();
  if (!q) return -1;
  const n = options.length;
  const repeated = q.length > 1 && [...q].every((c) => c === q[0]);
  const prefix = repeated ? q[0]! : q;
  // A fresh multi-letter search may stay on the current option; a single letter moves on.
  const start = prefix.length > 1 ? 0 : 1;
  for (let i = start; i < n + start; i++) {
    const at = (from + i + n) % n;
    const o = options[at];
    if (o && !o.disabled && o.label.toLowerCase().startsWith(prefix)) return at;
  }
  return -1;
}

/**
 * Options whose label, hint or value contains every word of `query` (case and accents ignored), for a
 * searchable list. "kolk" finds Asia/Kolkata, "india time" finds it by its hint, "new york" by its value.
 */
export function filterOptions<T extends ListOption & { hint?: string }>(options: readonly T[], query: string): T[] {
  const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[_/]/g, " ");
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...options];
  return options.filter((o) => {
    const text = fold(`${o.label} ${o.hint ?? ""} ${o.value}`);
    return words.every((w) => text.includes(w));
  });
}
