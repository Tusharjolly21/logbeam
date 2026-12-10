import { formatLocalDate, localDayKey, localFields } from "../timezone";
import type { DateRange } from "../range";
import { CHANNEL_LABELS, isChannel } from "../stats/channels";
import { parsePlace } from "../stats/places";
import { DIMENSIONS, type Dimension } from "../stats/dimensions";
import { isContains, type Filter } from "../stats/filters";
import type { EngagementStats, EventStats, StatsSource } from "../stats/types";
import { toCsv } from "./csv";
import type { ZipEntry } from "./zip";

/** The parts of the analytics store an export reads. */
export type ExportStats = StatsSource & EngagementStats & Pick<EventStats, "eventNames">;

/** Most rows per breakdown file. Far more than any panel shows; the long tail beyond is rarely useful. */
export const ROW_LIMIT = 1000;

const FILE: Record<Dimension, { file: string; column: string }> = {
  page: { file: "pages", column: "page" },
  entry_page: { file: "entry_pages", column: "entry page" },
  exit_page: { file: "exit_pages", column: "exit page" },
  hostname: { file: "hostnames", column: "hostname" },
  source: { file: "sources", column: "source" },
  channel: { file: "channels", column: "channel" },
  ai_source: { file: "ai_sources", column: "AI source" },
  utm_source: { file: "utm_sources", column: "utm_source" },
  utm_medium: { file: "utm_mediums", column: "utm_medium" },
  utm_campaign: { file: "utm_campaigns", column: "utm_campaign" },
  device: { file: "devices", column: "device" },
  browser: { file: "browsers", column: "browser" },
  os: { file: "operating_systems", column: "operating system" },
  country: { file: "countries", column: "country" },
  region: { file: "regions", column: "region" },
  city: { file: "cities", column: "city" },
};

/** A row's value as a spreadsheet shows it: channels by name ("Organic search"), places as "Mumbai, Maharashtra, IN", "" as "(none)". */
function cell(d: Dimension, key: string): string {
  if (d === "channel" && isChannel(key)) return CHANNEL_LABELS[key];
  const place = d === "region" || d === "city" ? parsePlace(key) : null;
  if (place) return [place.city, place.region, place.country].filter(Boolean).join(", ");
  return key || "(none)";
}

/** "YYYY-MM-DD" of the day an instant falls on, in the range's time zone. */
const dayIn = (range: DateRange, d: Date) => localDayKey(d.toISOString(), range.timeZone);
const firstDay = (range: DateRange) => dayIn(range, range.start);
/** The last day inside the range: `end` is exclusive. */
export const lastDay = (range: DateRange) => dayIn(range, new Date(range.end.getTime() - 1));

/** Column heading of the visitors file: what each row's first cell is. */
const BUCKET_COLUMN: Record<DateRange["interval"], string> = { hour: "hour", day: "date", week: "week starting", month: "month" };

/**
 * A bucket's start as local wall time: "2026-12-04" for days and weeks (the day the week, or the range, starts),
 * "2026-12" for months, "2026-12-04 15:00" for hours.
 */
function bucketCell(range: DateRange, iso: string): string {
  if (range.interval === "day" || range.interval === "week") return localDayKey(iso, range.timeZone);
  if (range.interval === "month") return localDayKey(iso, range.timeZone).slice(0, 7);
  const f = localFields(new Date(iso), range.timeZone);
  return `${formatLocalDate(f)} ${String(f.hour).padStart(2, "0")}:${String(f.minute).padStart(2, "0")}`;
}

export interface ExportInput {
  siteId: string;
  domain: string;
  range: DateRange;
  filters: readonly Filter[];
  now: Date;
}

/** Every report of the overview as CSV files, with the range and filters applied. */
export async function buildExport(stats: ExportStats, input: ExportInput): Promise<ZipEntry[]> {
  const { siteId, range, filters, now } = input;
  const enc = new TextEncoder();
  // Custom events cannot be filtered yet, so they are left out of a filtered export rather than not adding up.
  const [summary, engagement, series, events, ...breakdowns] = await Promise.all([
    stats.summary(siteId, range, filters),
    stats.engagement(siteId, range, filters),
    stats.series(siteId, range, now, filters),
    filters.length === 0 ? stats.eventNames(siteId, range, ROW_LIMIT) : Promise.resolve(null),
    ...DIMENSIONS.map((d) => stats.breakdown(siteId, range, d, ROW_LIMIT, filters)),
  ]);

  const bounceRate = engagement.sessions > 0 ? Math.round((engagement.bounces / engagement.sessions) * 1000) / 10 : null;
  const files: { name: string; csv: string }[] = [
    {
      name: "summary.csv",
      csv: toCsv(
        ["site", "from", "to", "filters", "visitors", "pageviews", "visits", "bounce rate (%)", "visit duration (s)"],
        [[input.domain, firstDay(range), lastDay(range), filters.map(describeFilter).join("; "), summary.visitors, summary.pageviews, engagement.sessions, bounceRate, engagement.medianDurationSeconds]],
      ),
    },
    {
      name: "visitors.csv",
      csv: toCsv([`${BUCKET_COLUMN[range.interval]} (${range.timeZone})`, "visitors", "pageviews"], series.map((p) => [bucketCell(range, p.t), p.visitors, p.pageviews])),
    },
    ...DIMENSIONS.map((d, i) => ({
      name: `${FILE[d].file}.csv`,
      csv: toCsv([FILE[d].column, "visitors", "pageviews"], breakdowns[i]!.map((r) => [cell(d, r.key), r.visitors, r.pageviews])),
    })),
  ];
  if (events) files.push({ name: "custom_events.csv", csv: toCsv(["event", "visitors", "events"], events.map((e) => [e.key, e.visitors, e.events])) });
  return files.map((f) => ({ name: f.name, data: enc.encode(f.csv) }));
}

/** "logbeam-example.com-2026-11-01-to-2026-11-30.zip", safe in a Content-Disposition header. */
export function exportFileName(domain: string, range: DateRange): string {
  const safe = domain.replace(/[^A-Za-z0-9.-]/g, "_");
  return `logbeam-${safe}-${firstDay(range)}-to-${lastDay(range)}.zip`;
}

/** "source=(none)", "country!=IN", "page~blog", "page!~blog": one filter in the summary file. */
export function describeFilter(f: Filter): string {
  const op = { is: "=", is_not: "!=", contains: "~", not_contains: "!~" }[f.op ?? "is"];
  return `${f.dimension}${op}${isContains(f.op) ? f.value : f.value || "(none)"}`;
}
