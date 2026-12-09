/**
 * Pure helpers for reading a chart one point at a time, with a pointer, a finger or the keyboard.
 * "Slots" are bar charts (each point owns an equal column); "points" are line charts (the first
 * and last points sit on the edges).
 */
export type ScrubLayout = "slots" | "points";

/** The point under x pixels across a chart width pixels wide, or null when there is none. */
export function indexAt(x: number, width: number, n: number, layout: ScrubLayout = "slots"): number | null {
  if (n <= 0 || width <= 0) return null;
  const f = Math.min(Math.max(x / width, 0), 1);
  const i = layout === "slots" ? Math.floor(f * n) : Math.round(f * (n - 1));
  return Math.min(n - 1, Math.max(0, i));
}

/** Where point i sits across the chart, from 0 to 1. */
export function positionOf(i: number, n: number, layout: ScrubLayout = "slots"): number {
  if (n <= 0) return 0;
  if (layout === "slots") return (i + 0.5) / n;
  return n === 1 ? 0.5 : i / (n - 1);
}

/** The point a key moves to: arrows step, Home and End jump, anything else returns undefined. */
export function stepIndex(current: number | null, key: string, n: number, fallback = n - 1): number | undefined {
  if (n <= 0) return undefined;
  const at = current ?? fallback;
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return current === null ? at : Math.max(0, at - 1);
    case "ArrowRight":
    case "ArrowUp":
      return current === null ? at : Math.min(n - 1, at + 1);
    case "Home":
      return 0;
    case "End":
      return n - 1;
    default:
      return undefined;
  }
}

/** "now", "1 min ago", "14 min ago": how long before `now` a minute bucket started. */
export function minutesAgo(iso: string, now: Date): string {
  const m = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (m <= 0) return "now";
  return m === 1 ? "1 min ago" : `${m} min ago`;
}
