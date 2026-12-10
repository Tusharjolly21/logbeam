import type { Interval } from "./range";
import { zoneOffsetLabel } from "./timezone-names";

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

const bucketFormats = new Map<
  string,
  { day: Intl.DateTimeFormat; hour: Intl.DateTimeFormat; full: Intl.DateTimeFormat; zone: Intl.DateTimeFormat; month: Intl.DateTimeFormat; monthYear: Intl.DateTimeFormat; monthLong: Intl.DateTimeFormat }
>();
function bucketFormatsFor(timeZone: string) {
  let f = bucketFormats.get(timeZone);
  if (!f) {
    f = {
      day: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone }),
      hour: new Intl.DateTimeFormat("en", { hour: "numeric", timeZone }),
      full: new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone }),
      zone: new Intl.DateTimeFormat("en", { timeZoneName: "short", timeZone }),
      month: new Intl.DateTimeFormat("en", { month: "short", timeZone }),
      monthYear: new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone }),
      monthLong: new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone }),
    };
    bucketFormats.set(timeZone, f);
  }
  return f;
}

/**
 * Short axis label of a chart bucket, in the site's time zone: "3 PM" for an hour, "Dec 4" for a day or for the
 * week starting that day, "Dec 2026" for a month.
 */
export function bucketLabel(iso: string, interval: Interval, timeZone = "UTC"): string {
  const f = bucketFormatsFor(timeZone);
  const fmt = interval === "hour" ? f.hour : interval === "month" ? f.monthYear : f.day;
  return fmt.format(new Date(iso));
}

/**
 * Axis label of position i on a chart whose buckets start at `times`: like bucketLabel, except that an hour
 * starting a new day reads as that day ("Dec 10" instead of "12 AM"), so "Last 24 hours" shows where
 * yesterday ends. The first position is always its hour. Months name the year only on the first point and on
 * January ("Jan 2026", "Feb", "Mar"), so twelve labels fit.
 */
export function axisLabel(times: readonly string[], i: number, interval: Interval, timeZone = "UTC"): string {
  const iso = times[i];
  if (iso === undefined) return "";
  if (interval === "month") {
    const f = bucketFormatsFor(timeZone);
    const d = new Date(iso);
    const short = f.month.format(d);
    return i === 0 || short === "Jan" ? f.monthYear.format(d) : short;
  }
  if (interval === "hour" && i > 0) {
    const f = bucketFormatsFor(timeZone);
    const prev = times[i - 1]!;
    if (f.day.format(new Date(prev)) !== f.day.format(new Date(iso))) return f.day.format(new Date(iso));
  }
  return bucketLabel(iso, interval, timeZone);
}

/** The first hourly position that starts a new day (where axisLabel names the day), or 0 when there is none. */
export function dayStart(times: readonly string[], interval: Interval, timeZone = "UTC"): number {
  if (interval !== "hour") return 0;
  for (let i = 1; i < times.length; i++) if (axisLabel(times, i, interval, timeZone) !== bucketLabel(times[i]!, interval, timeZone)) return i;
  return 0;
}

/**
 * Full name of a chart bucket: "Fri, Dec 4, 2026", "Fri, Dec 4, 2026, 3 PM GMT+5:30", "Week of Mon, Nov 30, 2026"
 * or "December 2026".
 */
export function bucketTitle(iso: string, interval: Interval, timeZone = "UTC"): string {
  const d = new Date(iso);
  const f = bucketFormatsFor(timeZone);
  if (interval === "day") return f.full.format(d);
  if (interval === "week") return `Week of ${f.full.format(d)}`;
  if (interval === "month") return f.monthLong.format(d);
  const zone = f.zone.formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? timeZone;
  return `${f.full.format(d)}, ${f.hour.format(d)} ${zone}`;
}

/**
 * Name of a week or month bucket that the period cuts short, from its first to its last day:
 * "Sep 12 – Sep 13, 2026 (part week)". `endIso` is where the bucket ends (exclusive).
 */
export function partBucketTitle(iso: string, endIso: string, interval: "week" | "month", timeZone = "UTC"): string {
  const f = bucketFormatsFor(timeZone);
  const last = new Date(Date.parse(endIso) - 1);
  const year = new Intl.DateTimeFormat("en", { year: "numeric", timeZone }).format(last);
  return `${f.day.format(new Date(iso))} – ${f.day.format(last)}, ${year} (part ${interval})`;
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

const zoned = new Map<string, { date: Intl.DateTimeFormat; time: Intl.DateTimeFormat }>();
function formatsFor(timeZone: string) {
  let f = zoned.get(timeZone);
  if (!f) {
    f = {
      date: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone }),
      time: new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", timeZone }),
    };
    zoned.set(timeZone, f);
  }
  return f;
}

/** "Nov 27, 2026, 6:23 PM" in the given IANA time zone (UTC by default). */
export function formatDateTime(iso: string, timeZone = "UTC"): string {
  const d = new Date(iso);
  const f = formatsFor(timeZone);
  return `${f.date.format(d)}, ${f.time.format(d)}`;
}

const shortFormats = new Map<string, { year: Intl.DateTimeFormat; day: Intl.DateTimeFormat }>();

/**
 * "Nov 27, 6:23 PM" for a time in the current year (in that zone), else "Nov 27, 2025, 6:23 PM".
 * For table cells, where the year on every row only pushes the last columns off screen.
 */
export function formatShortDateTime(iso: string, timeZone = "UTC", now: Date = new Date()): string {
  const d = new Date(iso);
  let f = shortFormats.get(timeZone);
  if (!f) {
    f = { year: new Intl.DateTimeFormat("en", { year: "numeric", timeZone }), day: new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone }) };
    shortFormats.set(timeZone, f);
  }
  if (f.year.format(d) !== f.year.format(now)) return formatDateTime(iso, timeZone);
  return `${f.day.format(d)}, ${formatsFor(timeZone).time.format(d)}`;
}

/** "Nov 27, 2026, 6:23 PM UTC+5:30": formatDateTime with the zone's offset after it, for times shown as plain text. */
export function formatZonedDateTime(iso: string, timeZone = "UTC"): string {
  return `${formatDateTime(iso, timeZone)} ${zoneOffsetLabel(timeZone, new Date(iso))}`;
}

/** "6:23 PM" in the given IANA time zone (UTC by default). */
export function formatTime(iso: string, timeZone = "UTC"): string {
  return formatsFor(timeZone).time.format(new Date(iso));
}

/** A span in seconds as its two largest units: "8d 19h", "5h 12m", "2m 18s", "47s". */
export function formatSpan(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

/** The pause between two visits: "12 minutes later", "5 hours later", "3 days later". */
export function formatGap(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"} later`;
  if (s < 3600) return unit(Math.max(1, Math.floor(s / 60)), "minute");
  if (s < 86400) return unit(Math.floor(s / 3600), "hour");
  return unit(Math.floor(s / 86400), "day");
}

/**
 * Minor units as money in the given ISO currency: "$19.00", "€7.82". Whole amounts of 1,000 and
 * more drop the cents ("$12,400"), so KPI tiles stay short. "–" when there is no currency yet.
 */
export function formatMoney(cents: number, currency: string): string {
  if (!currency) return "–";
  const whole = Math.abs(cents) >= 100_000;
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 }).format(cents / 100);
  } catch {
    // Not a valid ISO code: show the number and the code as sent.
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}
