import type { ClickHouseClient } from "../clickhouse-client";
import { fromChTs } from "../realtime/clickhouse";
import { DAY } from "./assess";
import type { ActivitySource, SiteActivity } from "./types";

const chTs = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");
/** What counts as a visit, as on the dashboard and the install check: page views and custom events. */
const COUNTED = "type IN ('pageview', 'event')";

/**
 * ClickHouse reads for the health job. `recent` is one grouped pass over the window; the counts are narrow
 * primary-key ranges (ORDER BY site_id, ts) and only run for sites that have gone quiet.
 */
export class ClickHouseActivity implements ActivitySource {
  constructor(private readonly client: ClickHouseClient, private readonly table = "events") {}

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async recent(since: Date, now: Date): Promise<SiteActivity[]> {
    const rows = await this.rows<{ site_id: string; first: string; last: string; n: string }>(
      `SELECT site_id, min(ts) AS first, max(ts) AS last, count() AS n FROM ${this.table}
       WHERE ts >= {since:DateTime64(3, 'UTC')} AND ts <= {now:DateTime64(3, 'UTC')} AND ${COUNTED}
       GROUP BY site_id`,
      { since: chTs(since), now: chTs(now) },
    );
    return rows.map((r) => ({ siteId: r.site_id, firstAt: new Date(fromChTs(r.first)), lastAt: new Date(fromChTs(r.last)), events: Number(r.n) }));
  }

  async visitsByDay(siteId: string, start: Date, length: number, days: number): Promise<number[]> {
    const from = new Date(start.getTime() - days * DAY);
    // Milliseconds since `from` are never negative here, so the modulo picks the same clock span on every day and the
    // division names the day. An event with no session (server events) is a visit of its own.
    const rows = await this.rows<{ d: string; n: string }>(
      `SELECT intDiv(toUnixTimestamp64Milli(ts) - {fromMs:Int64}, ${DAY}) AS d, uniqExact(if(session_id = '', event_id, session_id)) AS n
       FROM ${this.table}
       WHERE site_id = {site:String} AND ts >= {from:DateTime64(3, 'UTC')} AND ts < {to:DateTime64(3, 'UTC')} AND ${COUNTED}
         AND (toUnixTimestamp64Milli(ts) - {fromMs:Int64}) % ${DAY} < {lenMs:Int64}
       GROUP BY d`,
      { site: siteId, from: chTs(from), to: chTs(start), fromMs: from.getTime(), lenMs: Math.min(length, DAY) },
    );
    return byDaysBefore(rows.map((r) => [Number(r.d), Number(r.n)]), days);
  }
}

/** Visits per day bucket (0 = the oldest of `days`) to an array whose index 0 is the most recent day. */
function byDaysBefore(buckets: Iterable<readonly [number, number]>, days: number): number[] {
  const out = new Array<number>(days).fill(0);
  for (const [d, n] of buckets) if (d >= 0 && d < days) out[days - 1 - d] = n;
  return out;
}

/** One stored event, as far as health needs it. */
export interface ActivityEvent {
  site_id: string;
  ts: string;
  type: string;
  /** Empty or missing: the event is a visit of its own, as on ClickHouse. */
  session_id?: string;
}

/** The same rules on an array of events, for tests and demo mode. */
export class MemoryActivity implements ActivitySource {
  constructor(private readonly events: () => readonly ActivityEvent[]) {}

  static of(events: readonly ActivityEvent[]): MemoryActivity {
    return new MemoryActivity(() => events);
  }

  private counted(siteId?: string) {
    return this.events()
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => (e.type === "pageview" || e.type === "event") && (siteId === undefined || e.site_id === siteId))
      .map(({ e, i }) => ({ site: e.site_id, t: new Date(e.ts).getTime(), session: e.session_id || `#event-${i}` }));
  }

  async recent(since: Date, now: Date): Promise<SiteActivity[]> {
    const bySite = new Map<string, { first: number; last: number; n: number }>();
    for (const e of this.counted()) {
      if (e.t < since.getTime() || e.t > now.getTime()) continue;
      const cur = bySite.get(e.site);
      bySite.set(e.site, { first: Math.min(cur?.first ?? e.t, e.t), last: Math.max(cur?.last ?? e.t, e.t), n: (cur?.n ?? 0) + 1 });
    }
    return [...bySite].map(([siteId, s]) => ({ siteId, firstAt: new Date(s.first), lastAt: new Date(s.last), events: s.n }));
  }

  async visitsByDay(siteId: string, start: Date, length: number, days: number): Promise<number[]> {
    const from = start.getTime() - days * DAY;
    const len = Math.min(length, DAY);
    const sessions = new Map<number, Set<string>>();
    for (const e of this.counted(siteId)) {
      if (e.t < from || e.t >= start.getTime() || (e.t - from) % DAY >= len) continue;
      const d = Math.floor((e.t - from) / DAY);
      sessions.set(d, (sessions.get(d) ?? new Set()).add(e.session));
    }
    return byDaysBefore([...sessions].map(([d, s]) => [d, s.size] as const), days);
  }
}
