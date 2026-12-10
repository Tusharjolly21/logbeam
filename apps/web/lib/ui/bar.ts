/**
 * How much of its row a bar fills, in percent of the row: `value` against the list's largest value.
 * Any value above zero shows at least MIN_BAR_PERCENT, so it is seen; zero shows no fill at all.
 */
export const MIN_BAR_PERCENT = 1.5;

export function barPercent(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.min(100, Math.max(MIN_BAR_PERCENT, (value / max) * 100));
}
