import type { DateRange } from "../range";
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
  visitor_id: string;
}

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

  async topPages(siteId: string, range: DateRange, limit: number): Promise<Row[]> {
    return this.breakdown((ev) => ev.path, siteId, range, limit);
  }

  /** Entry source per visitor per day; self-referrals count as direct. */
  async topReferrers(siteId: string, range: DateRange, limit: number): Promise<Row[]> {
    const visits = groupBy(this.select(siteId, range), (ev) => `${ev.ts.slice(0, 10)}|${ev.visitor_id}`);
    const totals = new Map<string, Row>();
    for (const evs of visits.values()) {
      const first = evs.reduce((a, b) => (Date.parse(b.ts) < Date.parse(a.ts) ? b : a));
      const key = first.referrer === first.host ? "" : first.referrer;
      const row = totals.get(key) ?? { key, pageviews: 0, visitors: 0 };
      row.visitors += 1;
      row.pageviews += new Set(evs.map((e) => e.event_id)).size;
      totals.set(key, row);
    }
    return rank([...totals.values()], limit);
  }

  private breakdown(key: (ev: StoredEvent) => string, siteId: string, range: DateRange, limit: number): Row[] {
    return rank([...groupBy(this.select(siteId, range), key)].map(([k, evs]) => ({ key: k, ...count(evs) })), limit);
  }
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
