import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { DIMENSIONS, type BreakdownDimension, type Engagement, type Totals } from "../ports";
import { change, fail, limit, ok, percent, periodShape, READ_ONLY, scopedTool, siteId, withShares, type SiteArgs, type ToolDeps } from "./shared";

const bounceRate = (e: Engagement) => (e.sessions === 0 ? null : percent(e.bounces, e.sessions));

/** What each breakdown row's key is called in the answer, so the model reads "country", not "key". */
const KEY_NAME: Record<BreakdownDimension, string> = {
  page: "path",
  entry_page: "path",
  exit_page: "path",
  source: "source",
  utm_source: "utm_source",
  utm_medium: "utm_medium",
  utm_campaign: "utm_campaign",
  country: "country",
  device: "device",
  browser: "browser",
  os: "os",
  hostname: "hostname",
};
const EMPTY_LABEL: Record<BreakdownDimension, string> = {
  page: "(unknown)",
  entry_page: "(unknown)",
  exit_page: "(unknown)",
  source: "(direct)",
  utm_source: "(none)",
  utm_medium: "(none)",
  utm_campaign: "(none)",
  country: "(unknown)",
  device: "(unknown)",
  browser: "(unknown)",
  os: "(unknown)",
  hostname: "(unknown)",
};

/** list_sites, the overview, top pages and sources, and any other breakdown. */
export function registerTrafficTools(server: McpServer, deps: ToolDeps): void {
  const { principal, reader, sites, logger } = deps;
  const scoped = scopedTool(deps);
  const allowed = new Set(principal.siteIds);

  server.registerTool(
    "list_sites",
    {
      title: "List sites",
      description: "Lists the websites this connection can read, with their ids. Call this first to get a site_id.",
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const all = await sites.listForWorkspace(principal.workspaceId);
        return ok({ sites: all.filter((s) => allowed.has(s.id)).map((s) => ({ site_id: s.id, name: s.name, domain: s.domain })) });
      } catch (err) {
        logger.error("mcp tool failed", { tool: "list_sites", tokenId: principal.tokenId, error: String(err) });
        return fail("Could not load sites right now. Try again in a moment.");
      }
    },
  );

  server.registerTool(
    "get_traffic_overview",
    {
      title: "Traffic overview",
      description:
        "Visitors, pageviews, sessions, bounce rate and median visit duration for a site over a time window, the change versus " +
        "the previous window of the same length (compared up to the same point in time), and a time series (hourly for 1-2 day windows, daily otherwise).",
      inputSchema: { site_id: siteId, ...periodShape, include_series: z.boolean().optional().describe("Include the time series. Default true.") },
      annotations: READ_ONLY,
    },
    scoped("get_traffic_overview", async (site, period, args: SiteArgs & { include_series?: boolean }) => {
      const r = await reader.overview(site, period);
      const totals = (t: Totals, e: Engagement) => ({
        visitors: t.visitors,
        pageviews: t.pageviews,
        sessions: e.sessions,
        bounce_rate_percent: bounceRate(e),
        median_visit_seconds: e.medianDurationSeconds,
      });
      const now = totals(r.current, r.engagement);
      const before = totals(r.previous, r.previousEngagement);
      const delta = (a: number | null, b: number | null) => (a === null || b === null ? null : change(a, b));
      return ok({
        site_id: site,
        period: r.period,
        current: now,
        previous: before,
        change_percent: {
          visitors: change(now.visitors, before.visitors),
          pageviews: change(now.pageviews, before.pageviews),
          sessions: change(now.sessions, before.sessions),
          bounce_rate: delta(now.bounce_rate_percent, before.bounce_rate_percent),
          median_visit_seconds: delta(now.median_visit_seconds, before.median_visit_seconds),
        },
        ...(args.include_series === false ? {} : { series: r.series }),
      });
    }),
  );

  server.registerTool(
    "get_top_pages",
    {
      title: "Top pages",
      description: "Most visited pages (URL paths) of a site, by visitors, with pageviews.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_top_pages", async (site, period, args: SiteArgs & { limit?: number }) => {
      const r = await reader.topPages(site, period, args.limit ?? 10);
      return ok({ site_id: site, period: r.period, pages: withShares(r.rows, (k) => ({ path: k })) });
    }),
  );

  server.registerTool(
    "get_traffic_sources",
    {
      title: "Traffic sources",
      description:
        "Where visitors came from: the referring website of each visitor's first pageview of the day. " +
        "source \"(direct)\" means no referrer (typed URL, bookmark, app, or a stripped referrer). visitor_share_percent is the share among the returned rows.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_traffic_sources", async (site, period, args: SiteArgs & { limit?: number }) => {
      const r = await reader.topSources(site, period, args.limit ?? 10);
      return ok({ site_id: site, period: r.period, sources: withShares(r.rows, (k) => ({ source: k === "" ? "(direct)" : k })) });
    }),
  );

  server.registerTool(
    "get_breakdown",
    {
      title: "Breakdown",
      description:
        "Visitors and pageviews of a site split by one dimension: country (ISO code), device, browser, os, hostname, page, " +
        "entry_page or exit_page (first or last page of each visit), source, or utm_source / utm_medium / utm_campaign " +
        "(sources, UTM tags and entry pages come from each visitor's first pageview of the day). Sorted by visitors.",
      inputSchema: { site_id: siteId, dimension: z.enum(DIMENSIONS).describe("What to split traffic by."), ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_breakdown", async (site, period, args: SiteArgs & { dimension: BreakdownDimension; limit?: number }) => {
      const r = await reader.breakdown(site, period, args.dimension, args.limit ?? 10);
      const name = KEY_NAME[args.dimension];
      return ok({ site_id: site, dimension: args.dimension, period: r.period, rows: withShares(r.rows, (k) => ({ [name]: k === "" ? EMPTY_LABEL[args.dimension] : k })) });
    }),
  );
}
