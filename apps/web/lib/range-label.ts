import { PRESETS, rangeDays, type DateRange } from "./range";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-03" as "Dec 3", with the year when `withYear`. */
function day(iso: string, withYear: boolean): string {
  const [y, m, d] = iso.split("-");
  return `${MONTHS[Number(m) - 1]} ${Number(d)}${withYear ? `, ${y}` : ""}`;
}

/**
 * What the date button says: the preset's name ("Last 7 days"), or the custom days as
 * "Dec 1 – Dec 5". The year shows only when the two days are in different years.
 */
export function rangeLabel(range: DateRange): string {
  const preset = PRESETS.find((p) => p.value === range.preset);
  if (preset) return preset.label;
  const { first, last } = rangeDays(range);
  const years = first.slice(0, 4) !== last.slice(0, 4);
  return first === last ? day(first, years) : `${day(first, years)} – ${day(last, years)}`;
}
