import type { DateRange } from "../range";
import { ATTRIBUTION, type Dimension } from "./dimensions";
import { fillSeries } from "./series";
import type { Point, Row, StatsSource, Summary } from "./types";

/** The columns the dashboard reads. A subset of the ClickHouse events table. */
export interface StoredEvent {
  event_id: string;
  site_id: string;
  ts: string;
  type: string;
  host: string;
  path: string;
  referrer: string;
  /** UTM tags of the page URL, keyed "utm_source", "utm_medium"... */
  utm: Record<string, string>;
  /** ISO 3166-1 alpha-2, or "" when unknown. */
  country: string;
  device: string;
  browser: string;
  os: string;
  visitor_id: string;
}

/** How each dimension is read from an event. Mirrors COLUMN in clickhouse.ts. */
const READ: Record<Dimension, (ev: StoredEvent) => string> = {
  page: (ev) => ev.path,
  source: (ev) => (ev.referrer === ev.host ? "" : ev.referrer),
  utm_source: (ev) => ev.utm.utm_source ?? "",
  utm_medium: (ev) => ev.utm.utm_medium ?? "",
  utm_campaign: (ev) => ev.utm.utm_campaign ?? "",
  device: (ev) => ev.device,
  browser: (ev) => ev.browser,
  os: (ev) => ev.os,
  country: (ev) => ev.country,
};

/**
 * In-memory implementation with the same counting rules as ClickHouseStats:
 * distinct event_id for pageviews, distinct visitors per UTC day summed over the range.
 * Used by tests and by demo mode (no ClickHouse configured).
 */
export class MemoryStats implements StatsSource {
  constructor(private readonly events: StoredEvent[]) {}

  private select(siteId: string, range: DateRange): StoredEvent[] {
    const s = range.start.getTime();
    const e = range.end.getTime();
    return this.events.filter((ev) => {
      const t = Date.parse(ev.ts);
      return ev.site_id === siteId && ev.type === "pageview" && t >= s && t < e;
    });
  }

  async summary(siteId: string, range: DateRange): Promise<Summary> {
    return count(this.select(siteId, range));
  }

  async series(siteId: string, range: DateRange, now: Date = new Date()): Promise<Point[]> {
    const step = range.interval === "hour" ? 3_600_000 : 86_400_000;
    const groups = groupBy(this.select(siteId, range), (ev) => {
      const t = Date.parse(ev.ts);
      return new Date(t - (t % step)).toISOString();
    });
    const points = [...groups].map(([t, evs]) => ({ t, ...count(evs) }));
    return fillSeries(range, points, now);
  }

  async breakdown(siteId: string, range: DateRange, dimension: Dimension, limit: number): Promise<Row[]> {
    const read = READ[dimension];
    const events = this.select(siteId, range);
    return ATTRIBUTION[dimension] === "entry" ? rank(byEntry(events, read), limit) : rank(byEvent(events, read), limit);
  }
}

/** Each page view grouped by its own value. */
function byEvent(events: StoredEvent[], read: (ev: StoredEvent) => string): Row[] {
  return [...groupBy(events, read)].map(([key, evs]) => ({ key, ...count(evs) }));
}

/** Each visitor-day grouped by the value on its first page view. */
function byEntry(events: StoredEvent[], read: (ev: StoredEvent) => string): Row[] {
  const totals = new Map<string, Row>();
  for (const evs of groupBy(events, (ev) => `${ev.ts.slice(0, 10)}|${ev.visitor_id}`).values()) {
    const first = evs.reduce((a, b) => (Date.parse(b.ts) < Date.parse(a.ts) ? b : a));
    const key = read(first);
    const row = totals.get(key) ?? { key, pageviews: 0, visitors: 0 };
    row.visitors += 1;
    row.pageviews += new Set(evs.map((e) => e.event_id)).size;
    totals.set(key, row);
  }
  return [...totals.values()];
}

function rank(rows: Row[], limit: number): Row[] {
  rows.sort((a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return rows.slice(0, limit);
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}

function count(evs: StoredEvent[]): Summary {
  const ids = new Set(evs.map((e) => e.event_id));
  const perDay = groupBy(evs, (e) => e.ts.slice(0, 10));
  let visitors = 0;
  for (const dayEvs of perDay.values()) visitors += new Set(dayEvs.map((e) => e.visitor_id)).size;
  return { pageviews: ids.size, visitors };
}
