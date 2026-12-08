import type { DateRange } from "../range";
import { DIMENSIONS, type Dimension } from "../stats/dimensions";
import type { Filter } from "../stats/filters";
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
  ai_source: { file: "ai_sources", column: "AI source" },
  utm_source: { file: "utm_sources", column: "utm_source" },
  utm_medium: { file: "utm_mediums", column: "utm_medium" },
  utm_campaign: { file: "utm_campaigns", column: "utm_campaign" },
  device: { file: "devices", column: "device" },
  browser: { file: "browsers", column: "browser" },
  os: { file: "operating_systems", column: "operating system" },
  country: { file: "countries", column: "country" },
};

const day = (d: Date) => d.toISOString().slice(0, 10);
/** The last day inside the range: `end` is exclusive. */
export const lastDay = (range: DateRange) => day(new Date(range.end.getTime() - 1));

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
        [[input.domain, day(range.start), lastDay(range), filters.map((f) => `${f.dimension}=${f.value || "(none)"}`).join("; "), summary.visitors, summary.pageviews, engagement.sessions, bounceRate, engagement.medianDurationSeconds]],
      ),
    },
    {
      name: "visitors.csv",
      csv: toCsv([range.interval === "hour" ? "hour (UTC)" : "date (UTC)", "visitors", "pageviews"], series.map((p) => [range.interval === "hour" ? p.t : p.t.slice(0, 10), p.visitors, p.pageviews])),
    },
    ...DIMENSIONS.map((d, i) => ({
      name: `${FILE[d].file}.csv`,
      csv: toCsv([FILE[d].column, "visitors", "pageviews"], breakdowns[i]!.map((r) => [r.key || "(none)", r.visitors, r.pageviews])),
    })),
  ];
  if (events) files.push({ name: "custom_events.csv", csv: toCsv(["event", "visitors", "events"], events.map((e) => [e.key, e.visitors, e.events])) });
  return files.map((f) => ({ name: f.name, data: enc.encode(f.csv) }));
}

/** "logbeam-example.com-2026-11-01-to-2026-11-30.zip", safe in a Content-Disposition header. */
export function exportFileName(domain: string, range: DateRange): string {
  const safe = domain.replace(/[^A-Za-z0-9.-]/g, "_");
  return `logbeam-${safe}-${day(range.start)}-to-${lastDay(range)}.zip`;
}
