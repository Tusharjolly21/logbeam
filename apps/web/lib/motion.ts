/** Ease-out: fast start, gentle landing. `t` is progress from 0 to 1. */
export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - c, 3);
}

/** The number to show `elapsed` ms into a count from `from` to `to` lasting `duration` ms. Whole numbers only; the last frame is exactly `to`. */
export function countAt(from: number, to: number, elapsed: number, duration: number): number {
  if (duration <= 0 || elapsed >= duration) return to;
  return Math.round(from + (to - from) * easeOutCubic(elapsed / duration));
}
