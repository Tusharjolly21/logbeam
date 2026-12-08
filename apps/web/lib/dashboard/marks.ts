import type { Dimension } from "../stats/dimensions";

export type Tone = "blue" | "red" | "purple" | "teal" | "green" | "orange";

/** The fallback tile of a row with no logo or favicon: a globe tinted in `tone`. Never a bare letter. */
export interface RowMark {
  tone: Tone;
}

/** Tones a mark can take. The panel's own tone is left out so a mark never disappears into its bar. */
const MARK_TONES: readonly Tone[] = ["blue", "red", "purple", "teal", "green", "orange"];

/** Dimensions whose values are names of things (sites, browsers...) worth a tile when no logo or favicon is found. */
const MARKED: ReadonlySet<Dimension> = new Set<Dimension>(["source", "ai_source", "utm_source", "browser", "os", "device"]);

/** Stable small hash, so a value keeps its colour between renders and visits. */
function hash(text: string): number {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}

/**
 * Fallback tile for a row label, or null when the dimension has none (pages, countries, which
 * already carry a flag), the value is empty or it is a placeholder like "(not set)". Computed
 * locally: nothing is fetched, so no referrer is ever sent to a third-party icon service.
 */
export function rowMark(dimension: Dimension, value: string): RowMark | null {
  if (!MARKED.has(dimension)) return null;
  const first = value.replace(/^(https?:\/\/)?(www\.)?/i, "").charAt(0);
  if (!/\p{L}|\p{N}/u.test(first)) return null;
  return { tone: MARK_TONES[hash(value.toLowerCase()) % MARK_TONES.length]! };
}
