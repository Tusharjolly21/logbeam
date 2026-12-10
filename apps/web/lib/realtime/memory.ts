import { sourceOf } from "../stats/source";
import {
  DEFAULT_FEED_LIMIT,
  COUNTRY_LIMIT,
  DEFAULT_PAGE_LIMIT,
  MAX_FEED_LIMIT,
  type LiveEvent,
  type LiveEventType,
  type RealtimeOptions,
  type RealtimeSnapshot,
  type RealtimeSource,
} from "./types";
import { clampLimit, fillMinutes, realtimeWindow, visitorLabel } from "./window";

/** Columns the realtime view reads. A subset of the ClickHouse events table. */
export interface LiveStoredEvent {
  event_id: string;
  site_id: string;
  ts: string;
  type: string;
  name: string;
  host: string;
  path: string;
  referrer: string;
  country: string;
  device: string;
  browser: string;
  visitor_id: string;
}

const isLive = (type: string): type is LiveEventType => type === "pageview" || type === "event";

/**
 * In-memory implementation with the same rules as ClickHouseRealtime. Used by tests and demo mode.
 * Takes a loader so demo mode can generate fresh events for every request.
 */
export class MemoryRealtime implements RealtimeSource {
  constructor(private readonly load: (siteId: string, now: Date) => LiveStoredEvent[] | Promise<LiveStoredEvent[]>) {}

  static of(events: LiveStoredEvent[]): MemoryRealtime {
    return new MemoryRealtime(() => events);
  }

  async snapshot(siteId: string, now: Date, options: RealtimeOptions = {}): Promise<RealtimeSnapshot> {
    const pageLimit = clampLimit(options.pageLimit, DEFAULT_PAGE_LIMIT, 50);
    const feedLimit = clampLimit(options.feedLimit, DEFAULT_FEED_LIMIT, MAX_FEED_LIMIT);
    const win = realtimeWindow(now);
    const end = now.getTime();

    // Same event_id can appear more than once (retried batches); keep the latest copy.
    const latest = new Map<string, LiveStoredEvent & { t: number }>();
    for (const ev of await this.load(siteId, now)) {
      const t = Date.parse(ev.ts);
      if (ev.site_id !== siteId || !isLive(ev.type) || t < win.historySince.getTime() || t > end) continue;
      const prev = latest.get(ev.event_id);
      if (!prev || prev.t < t) latest.set(ev.event_id, { ...ev, t });
    }
    const events = [...latest.values()];

    const active = events.filter((e) => e.t >= win.activeSince.getTime());
    const currentPage = new Map<string, { path: string; t: number }>();
    for (const e of active) {
      if (e.type !== "pageview") continue;
      const prev = currentPage.get(e.visitor_id);
      if (!prev || prev.t < e.t) currentPage.set(e.visitor_id, { path: e.path, t: e.t });
    }
    const pageCounts = new Map<string, number>();
    for (const { path } of currentPage.values()) pageCounts.set(path, (pageCounts.get(path) ?? 0) + 1);
    const pages = [...pageCounts]
      .map(([path, visitors]) => ({ path, visitors }))
      .sort((a, b) => b.visitors - a.visitors || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .slice(0, pageLimit);

    const lastCountry = new Map<string, { country: string; t: number }>();
    for (const e of active) {
      const prev = lastCountry.get(e.visitor_id);
      if (!prev || prev.t < e.t) lastCountry.set(e.visitor_id, { country: e.country, t: e.t });
    }
    const countryCounts = new Map<string, number>();
    for (const { country } of lastCountry.values()) if (country) countryCounts.set(country, (countryCounts.get(country) ?? 0) + 1);
    const countries = [...countryCounts]
      .map(([country, visitors]) => ({ country, visitors }))
      .sort((a, b) => b.visitors - a.visitors || (a.country < b.country ? -1 : a.country > b.country ? 1 : 0))
      .slice(0, COUNTRY_LIMIT);

    const minuteGroups = new Map<string, { visitors: Set<string>; pageviews: number }>();
    for (const e of events) {
      const key = new Date(e.t - (e.t % 60_000)).toISOString();
      const g = minuteGroups.get(key) ?? { visitors: new Set<string>(), pageviews: 0 };
      g.visitors.add(e.visitor_id);
      if (e.type === "pageview") g.pageviews += 1;
      minuteGroups.set(key, g);
    }

    const feed: LiveEvent[] = events
      .sort((a, b) => b.t - a.t || (a.event_id < b.event_id ? 1 : -1))
      .slice(0, feedLimit)
      .map((e) => ({
        id: e.event_id,
        ts: new Date(e.t).toISOString(),
        type: e.type as LiveEventType,
        name: e.type === "event" ? e.name : "",
        path: e.path,
        referrer: sourceOf(e.referrer, e.host),
        country: e.country,
        device: e.device,
        browser: e.browser,
        visitor: visitorLabel(e.visitor_id),
        visitorId: e.visitor_id,
      }));

    return {
      now: now.toISOString(),
      windowMinutes: Math.round((end - win.activeSince.getTime()) / 60_000),
      visitors: new Set(active.map((e) => e.visitor_id)).size,
      pageviews: active.filter((e) => e.type === "pageview").length,
      pages,
      countries,
      minutes: fillMinutes(now, [...minuteGroups].map(([t, g]) => ({ t, visitors: g.visitors.size, pageviews: g.pageviews }))),
      feed,
    };
  }
}
