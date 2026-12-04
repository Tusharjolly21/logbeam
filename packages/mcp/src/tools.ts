import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { PERIOD_PRESETS, type AnalyticsReader, type BreakdownRow, type Logger, type Period, type Principal, type SiteCatalog, type Totals } from "./ports";

export const MAX_LIMIT = 100;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Same answer for a site that does not exist and one the token cannot see, so ids cannot be probed. */
export const SITE_NOT_FOUND = "Site not found, or this token has no access to it. Call list_sites to see the sites you can read.";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const siteId = z.string().min(1).max(100).describe("Site id from list_sites.");
const periodShape = {
  period: z.enum(PERIOD_PRESETS as [string, ...string[]]).optional()
    .describe("Time window: today, yesterday, 7d, 30d or 90d (days in UTC). Default 7d. Ignored when from and to are set."),
  from: z.string().regex(DAY_RE).optional().describe("First day, YYYY-MM-DD (UTC), inclusive. Use together with to."),
  to: z.string().regex(DAY_RE).optional().describe("Last day, YYYY-MM-DD (UTC), inclusive. Ranges longer than 366 days are shortened."),
};
const limit = z.number().int().min(1).max(MAX_LIMIT).optional().describe(`Rows to return, 1 to ${MAX_LIMIT}. Default 10.`);

type PeriodArgs = { period?: string; from?: string; to?: string };

export function toPeriod(a: PeriodArgs): Period | string {
  if (a.from || a.to) {
    if (!a.from || !a.to) return "Pass both from and to, or neither.";
    return { from: a.from, to: a.to };
  }
  return { preset: (a.period ?? "7d") as Extract<Period, { preset: unknown }>["preset"] };
}

/** Percent change rounded to one decimal, or null when there is nothing to compare with. */
export function change(current: number, previous: number): number | null {
  return previous === 0 ? null : Math.round(((current - previous) / previous) * 1000) / 10;
}

const share = (part: number, total: number) => (total === 0 ? 0 : Math.round((part / total) * 1000) / 10);

function ok(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
}
function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

export interface ToolDeps {
  principal: Principal;
  reader: AnalyticsReader;
  sites: SiteCatalog;
  logger: Logger;
}

/** Registers the read-only analytics tools, each bound to what the principal may see. */
export function registerTools(server: McpServer, deps: ToolDeps): void {
  const { principal, reader, sites, logger } = deps;
  const allowed = new Set(principal.siteIds);

  /** Runs a site-scoped tool: checks access, parses the period, hides internal errors. */
  const scoped = <A extends PeriodArgs & { site_id: string }>(name: string, run: (site: string, period: Period, args: A) => Promise<CallToolResult>) =>
    async (args: A): Promise<CallToolResult> => {
      if (!allowed.has(args.site_id)) return fail(SITE_NOT_FOUND);
      const period = toPeriod(args);
      if (typeof period === "string") return fail(period);
      try {
        return await run(args.site_id, period, args);
      } catch (err) {
        logger.error("mcp tool failed", { tool: name, tokenId: principal.tokenId, siteId: args.site_id, error: String(err) });
        return fail("The analytics store could not answer right now. Try again in a moment.");
      }
    };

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
        "Visitors and pageviews for a site over a time window, the change versus the previous window of the same length " +
        "(compared up to the same point in time), and a time series (hourly for 1-2 day windows, daily otherwise).",
      inputSchema: { site_id: siteId, ...periodShape, include_series: z.boolean().optional().describe("Include the time series. Default true.") },
      annotations: READ_ONLY,
    },
    scoped("get_traffic_overview", async (site, period, args: PeriodArgs & { site_id: string; include_series?: boolean }) => {
      const r = await reader.overview(site, period);
      const totals = (t: Totals) => ({ visitors: t.visitors, pageviews: t.pageviews });
      return ok({
        site_id: site,
        period: r.period,
        current: totals(r.current),
        previous: totals(r.previous),
        change_percent: { visitors: change(r.current.visitors, r.previous.visitors), pageviews: change(r.current.pageviews, r.previous.pageviews) },
        ...(args.include_series === false ? {} : { series: r.series }),
      });
    }),
  );

  const breakdown = (rows: BreakdownRow[], label: (key: string) => Record<string, string>) => {
    const total = rows.reduce((n, r) => n + r.visitors, 0);
    return rows.map((r) => ({ ...label(r.key), visitors: r.visitors, pageviews: r.pageviews, visitor_share_percent: share(r.visitors, total) }));
  };

  server.registerTool(
    "get_top_pages",
    {
      title: "Top pages",
      description: "Most visited pages (URL paths) of a site, by visitors, with pageviews.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_top_pages", async (site, period, args: PeriodArgs & { site_id: string; limit?: number }) => {
      const r = await reader.topPages(site, period, args.limit ?? 10);
      return ok({ site_id: site, period: r.period, pages: breakdown(r.rows, (k) => ({ path: k })) });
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
    scoped("get_traffic_sources", async (site, period, args: PeriodArgs & { site_id: string; limit?: number }) => {
      const r = await reader.topSources(site, period, args.limit ?? 10);
      return ok({ site_id: site, period: r.period, sources: breakdown(r.rows, (k) => ({ source: k === "" ? "(direct)" : k })) });
    }),
  );
}
