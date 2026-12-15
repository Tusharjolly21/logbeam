import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { LiveEvent } from "../ports";
import { fail, ok, READ_ONLY, scopedTool, siteId, type ToolDeps } from "./shared";

/** Feed events read per call: enough for every recent visitor's path over the last 30 minutes. */
export const LIVE_FEED_LIMIT = 200;
export const MAX_JOURNEYS = 50;

export interface JourneyStep {
  path: string;
  /** When the visitor arrived on this page, ISO. */
  at: string;
}

/** One visitor's path through the site in the live feed, oldest page first. */
export interface Journey {
  visitor: string;
  visitor_id: string;
  person: string | null;
  country: string | null;
  device: string;
  browser: string;
  /** Referrer host of their first page view in the feed; null for direct visits and visits that began before it. */
  came_from: string | null;
  /** Their latest page; null when they only sent custom events in the feed. */
  current_page: string | null;
  last_seen: string;
  /** Seen within the live window, so counted as on the site now. */
  active: boolean;
  pages: JourneyStep[];
  /** Custom events they sent, oldest first. */
  events: { name: string; at: string }[];
}

/** A visitor going from one page to another. */
export interface Move {
  visitor: string;
  visitor_id: string;
  from: string;
  to: string;
  at: string;
}

const byTime = (a: { ts: string }, b: { ts: string }) => (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0);

/**
 * Groups the live feed into each visitor's path, most recently seen visitor first, and lists every page-to-page
 * move, newest first. A reload of the same page is not a move. Pure, so the paths are unit tested.
 */
export function liveJourneys(feed: readonly LiveEvent[], now: Date, windowMinutes: number): { journeys: Journey[]; moves: Move[] } {
  const groups = new Map<string, LiveEvent[]>();
  for (const e of [...feed].sort(byTime)) {
    const list = groups.get(e.visitorId);
    if (list) list.push(e);
    else groups.set(e.visitorId, [e]);
  }
  const activeSince = now.getTime() - windowMinutes * 60_000;
  const journeys: Journey[] = [];
  const moves: Move[] = [];
  for (const events of groups.values()) {
    const last = events[events.length - 1]!;
    const views = events.filter((e) => e.type === "pageview");
    const pages: JourneyStep[] = [];
    for (const v of views) if (pages[pages.length - 1]?.path !== v.path) pages.push({ path: v.path, at: v.ts });
    for (let i = 1; i < pages.length; i++) moves.push({ visitor: last.visitor, visitor_id: last.visitorId, from: pages[i - 1]!.path, to: pages[i]!.path, at: pages[i]!.at });
    journeys.push({
      visitor: last.visitor,
      visitor_id: last.visitorId,
      person: [...events].reverse().find((e) => e.person)?.person ?? null,
      country: last.country || null,
      device: last.device,
      browser: last.browser,
      came_from: views[0]?.referrer || null,
      current_page: pages[pages.length - 1]?.path ?? null,
      last_seen: last.ts,
      active: Date.parse(last.ts) >= activeSince,
      pages,
      events: events.filter((e) => e.type === "event").map((e) => ({ name: e.name, at: e.ts })),
    });
  }
  journeys.sort((a, b) => (a.last_seen < b.last_seen ? 1 : a.last_seen > b.last_seen ? -1 : 0));
  moves.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return { journeys, moves };
}

/** Who is on a site right now and where they are going, as the dashboard's Realtime view shows it. */
export function registerLiveTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_live_visitors",
    {
      title: "Live visitors",
      description:
        "Who is on a site right now: visitors active in the last few minutes, the page each is on, countries, a per-minute count " +
        "for the last 30 minutes, and each recent visitor's path through the site (pages in order) with every page-to-page move. " +
        "Use it for \"how many people are on my site\", \"what are people looking at\" or \"where are visitors going\". Poll it to follow the site live.",
      inputSchema: {
        site_id: siteId,
        limit: z.number().int().min(1).max(MAX_JOURNEYS).optional().describe(`Visitor paths and moves to return, 1 to ${MAX_JOURNEYS}. Default 20.`),
      },
      annotations: { ...READ_ONLY, idempotentHint: false },
    },
    scoped("get_live_visitors", async (site, _period, args: { site_id: string; limit?: number }) => {
      const snap = await deps.reader.live(site, LIVE_FEED_LIMIT);
      if (!snap) return fail("Live visitors are not available on this LogBeam install.");
      const count = args.limit ?? 20;
      const { journeys, moves } = liveJourneys(snap.feed, new Date(snap.now), snap.windowMinutes);
      return ok({
        site_id: site,
        now: snap.now,
        window_minutes: snap.windowMinutes,
        visitors_now: snap.visitors,
        pageviews_now: snap.pageviews,
        pages_now: snap.pages,
        countries_now: snap.countries,
        minutes: snap.minutes,
        journeys: journeys.slice(0, count),
        moves: moves.slice(0, count),
      });
    }),
  );
}
