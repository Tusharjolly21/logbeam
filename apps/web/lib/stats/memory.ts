import type { DateRange } from "../range";
import type { JourneyEvent, VisitorRow } from "../journeys/types";
import { activeTimesWindow, localWeekdayHour, toActiveTimes, type ActiveHourRow, type ActiveTimes } from "./active-times";
import { isAiHost } from "./ai-sources";
import { ATTRIBUTION, type Dimension } from "./dimensions";
import { fillSeries } from "./series";
import { pathPatternToRegex } from "../goals/pattern";
import type { GoalMatcher } from "../goals/types";
import { funnelLevel, reachedPerStep } from "./funnel";
import { parseProps } from "./props";
import { sessionize, summarizeSessions, type Engagement } from "./sessions";
import type { ActivityStats, EngagementStats, EventRow, EventStats, FunnelStats, GoalResult, GoalStats, Point, Row, StatsSource, Summary, VisitorStats } from "./types";

/** The columns the dashboard reads. A subset of the ClickHouse events table. */
export interface StoredEvent {
  event_id: string;
  site_id: string;
  ts: string;
  type: string;
  /** "page_view" for pageviews, the event name for custom events. */
  name: string;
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
  /** JSON object text, as stored by the collector. */
  props: string;
}

/** How each dimension is read from an event. Mirrors COLUMN in clickhouse.ts. */
const READ: Record<Dimension, (ev: StoredEvent) => string> = {
  page: (ev) => ev.path,
  entry_page: (ev) => ev.path,
  exit_page: (ev) => ev.path,
  hostname: (ev) => ev.host,
  source: (ev) => (ev.referrer === ev.host ? "" : ev.referrer),
  ai_source: (ev) => (ev.referrer === ev.host ? "" : ev.referrer),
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
export class MemoryStats implements StatsSource, EventStats, GoalStats, FunnelStats, EngagementStats, ActivityStats, VisitorStats {
  constructor(private readonly events: StoredEvent[]) {}

  private select(siteId: string, range: DateRange, type = "pageview"): StoredEvent[] {
    const s = range.start.getTime();
    const e = range.end.getTime();
    return this.events.filter((ev) => {
      const t = Date.parse(ev.ts);
      return ev.site_id === siteId && ev.type === type && t >= s && t < e;
    });
  }

  private customEvents(siteId: string, range: DateRange, name: string): StoredEvent[] {
    return this.select(siteId, range, "event").filter((ev) => ev.name === name);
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
    const attribution = ATTRIBUTION[dimension];
    if (attribution === "event") return rank(byEvent(events, read), limit);
    const rows = byVisitDay(events, read, attribution === "entry" ? "first" : "last");
    return rank(dimension === "ai_source" ? rows.filter((r) => isAiHost(r.key)) : rows, limit);
  }

  async engagement(siteId: string, range: DateRange): Promise<Engagement> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const sessions = [...groupBy(events, (ev) => `${ev.ts.slice(0, 10)}|${ev.visitor_id}`).values()].flatMap((day) =>
      sessionize(day.map((ev) => ({ id: ev.event_id, t: Date.parse(ev.ts), kind: ev.type === "event" ? "event" : "pageview" }))),
    );
    return summarizeSessions(sessions);
  }

  async activeTimes(siteId: string, now: Date, timeZone: string): Promise<ActiveTimes> {
    const window = activeTimesWindow(now, timeZone);
    const range = { preset: "custom" as const, start: window.start, end: window.end, interval: "day" as const };
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    // Unique visitors per weekday, hour and local date, summed over the dates.
    const perHour = new Map<string, { weekday: number; hour: number; visitors: Set<string> }>();
    for (const ev of events) {
      const { weekday, hour, date } = localWeekdayHour(new Date(ev.ts), timeZone);
      const key = `${date}|${hour}`;
      const slot = perHour.get(key) ?? { weekday, hour, visitors: new Set<string>() };
      slot.visitors.add(ev.visitor_id);
      perHour.set(key, slot);
    }
    const sums = new Map<string, ActiveHourRow>();
    for (const { weekday, hour, visitors } of perHour.values()) {
      const key = `${weekday}|${hour}`;
      const row = sums.get(key) ?? { weekday, hour, visitors: 0 };
      row.visitors += visitors.size;
      sums.set(key, row);
    }
    return toActiveTimes(window, [...sums.values()]);
  }

  async visitors(siteId: string, range: DateRange, limit: number, offset: number): Promise<VisitorRow[]> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const rows = [...groupBy(events, (ev) => ev.visitor_id)].map(([visitorId, evs]): VisitorRow => {
      const sorted = [...evs].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      const first = sorted[0]!;
      const entry = sorted.find((e) => e.type === "pageview");
      return {
        visitorId,
        firstSeen: new Date(first.ts).toISOString(),
        lastSeen: new Date(sorted[sorted.length - 1]!.ts).toISOString(),
        pageviews: new Set(sorted.filter((e) => e.type === "pageview").map((e) => e.event_id)).size,
        events: new Set(sorted.filter((e) => e.type === "event").map((e) => e.event_id)).size,
        entryPath: entry?.path ?? "",
        entryReferrer: entry ? READ.source(entry) : "",
        country: first.country,
        device: first.device,
        browser: first.browser,
        os: first.os,
      };
    });
    rows.sort((a, b) => Date.parse(b.lastSeen) - Date.parse(a.lastSeen) || compare(a.visitorId, b.visitorId));
    return rows.slice(offset, offset + limit);
  }

  async visitorEvents(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<JourneyEvent[]> {
    const range = { preset: "custom" as const, start: from, end: to, interval: "day" as const };
    return [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")]
      .filter((ev) => ev.visitor_id === visitorId)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts) || compare(a.event_id, b.event_id))
      .slice(0, limit)
      .map((ev) => ({
        id: ev.event_id,
        ts: new Date(ev.ts).toISOString(),
        type: ev.type === "event" ? "event" : "pageview",
        name: ev.name,
        host: ev.host,
        path: ev.path,
        referrer: ev.referrer,
        country: ev.country,
        device: ev.device,
        browser: ev.browser,
        os: ev.os,
        props: parseProps(ev.props),
      }));
  }

  async goalConversions(siteId: string, range: DateRange, goals: readonly GoalMatcher[]): Promise<GoalResult[]> {
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    return goals.map((goal) => {
      const { pageviews, visitors } = count(events.filter(goalPredicate(goal)));
      return { visitors, conversions: pageviews };
    });
  }

  async funnel(siteId: string, range: DateRange, steps: readonly GoalMatcher[]): Promise<number[]> {
    if (steps.length === 0) return [];
    const matches = steps.map(goalPredicate);
    const events = [...this.select(siteId, range, "pageview"), ...this.select(siteId, range, "event")];
    const levels = new Map<number, number>();
    for (const day of groupBy(events, (ev) => `${ev.ts.slice(0, 10)}|${ev.visitor_id}`).values()) {
      const timeline = day.map((ev) => ({ ev, t: Date.parse(ev.ts) })).sort((a, b) => a.t - b.t);
      const level = funnelLevel(timeline, (x) => x.t, matches.map((m) => (x: { ev: StoredEvent }) => m(x.ev)), 86_400_000);
      if (level > 0) levels.set(level, (levels.get(level) ?? 0) + 1);
    }
    return reachedPerStep(steps.length, levels);
  }

  async eventNames(siteId: string, range: DateRange, limit: number): Promise<EventRow[]> {
    return rankEvents(eventRows(this.select(siteId, range, "event"), (ev) => ev.name), limit);
  }

  async eventPropertyKeys(siteId: string, range: DateRange, name: string, limit: number): Promise<string[]> {
    const counts = new Map<string, number>();
    for (const ev of this.customEvents(siteId, range, name)) for (const k of Object.keys(parseProps(ev.props))) counts.set(k, (counts.get(k) ?? 0) + 1);
    return [...counts]
      .sort(([a, x], [b, y]) => y - x || compare(a, b))
      .slice(0, limit)
      .map(([k]) => k);
  }

  async eventProperty(siteId: string, range: DateRange, name: string, prop: string, limit: number): Promise<EventRow[]> {
    return rankEvents(eventRows(this.customEvents(siteId, range, name), (ev) => propValue(ev.props, prop)), limit);
  }
}

/** Each page view grouped by its own value. */
function byEvent(events: StoredEvent[], read: (ev: StoredEvent) => string): Row[] {
  return [...groupBy(events, read)].map(([key, evs]) => ({ key, ...count(evs) }));
}

/** Each visitor-day grouped by the value on its first or last page view. */
function byVisitDay(events: StoredEvent[], read: (ev: StoredEvent) => string, which: "first" | "last"): Row[] {
  const totals = new Map<string, Row>();
  for (const evs of groupBy(events, (ev) => `${ev.ts.slice(0, 10)}|${ev.visitor_id}`).values()) {
    const pick = evs.reduce((a, b) => (which === "first" ? Date.parse(b.ts) < Date.parse(a.ts) : Date.parse(b.ts) > Date.parse(a.ts)) ? b : a);
    const key = read(pick);
    const row = totals.get(key) ?? { key, pageviews: 0, visitors: 0 };
    row.visitors += 1;
    row.pageviews += new Set(evs.map((e) => e.event_id)).size;
    totals.set(key, row);
  }
  return [...totals.values()];
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function rank(rows: Row[], limit: number): Row[] {
  rows.sort((a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || compare(a.key, b.key));
  return rows.slice(0, limit);
}

function rankEvents(rows: EventRow[], limit: number): EventRow[] {
  rows.sort((a, b) => b.visitors - a.visitors || b.events - a.events || compare(a.key, b.key));
  return rows.slice(0, limit);
}

function eventRows(events: StoredEvent[], key: (ev: StoredEvent) => string): EventRow[] {
  return [...groupBy(events, key)].map(([k, evs]) => {
    const { pageviews, visitors } = count(evs);
    return { key: k, events: pageviews, visitors };
  });
}

/** Mirrors goalCondition in clickhouse.ts. */
export function goalPredicate(goal: GoalMatcher): (ev: StoredEvent) => boolean {
  if (goal.kind === "event") return (ev) => ev.type === "event" && ev.name === goal.match;
  const re = new RegExp(pathPatternToRegex(goal.match));
  return (ev) => ev.type === "pageview" && re.test(ev.path);
}

/** Mirrors PROP_VALUE in clickhouse.ts. */
function propValue(text: string, prop: string): string {
  const props = parseProps(text);
  if (!Object.hasOwn(props, prop)) return "";
  const v = props[prop];
  return typeof v === "string" ? v : JSON.stringify(v);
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
