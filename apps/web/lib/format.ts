const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

/** Full under 10,000, compact above (12.3K). */
export function formatCount(n: number): string {
  return n < 10_000 ? full.format(n) : compact.format(n);
}

/** Percent change vs previous period, or null when there is no previous data. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Round axis maximum and evenly spaced ticks (0 included). */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.999; v += step) ticks.push(Math.round(v * 1000) / 1000);
  if (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}

const dayFmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const hourFmt = new Intl.DateTimeFormat("en", { hour: "numeric", timeZone: "UTC" });
const fullFmt = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function bucketLabel(iso: string, interval: "hour" | "day"): string {
  return interval === "hour" ? hourFmt.format(new Date(iso)) : dayFmt.format(new Date(iso));
}

export function bucketTitle(iso: string, interval: "hour" | "day"): string {
  const d = new Date(iso);
  return interval === "hour" ? `${fullFmt.format(d)}, ${hourFmt.format(d)} UTC` : fullFmt.format(d);
}

/** Conversion rate 0..1 as "12.3%" (one decimal under 10%, none above); "–" when unknown. */
export function formatRate(rate: number | null): string {
  if (rate === null) return "–";
  const pct = rate * 100;
  return `${pct > 0 && pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

/** Seconds as "47s", "2m 18s" or "1h 5m". Null (no data) is "–". */
export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "–";
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}
