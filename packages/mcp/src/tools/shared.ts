import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { PERIOD_PRESETS, type AnalyticsReader, type AnalyticsWriter, type BreakdownRow, type Logger, type Period, type Principal, type SiteCatalog, type WriteResult } from "../ports";

export const MAX_LIMIT = 100;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Same answer for a site that does not exist and one the token cannot see, so ids cannot be probed. */
export const SITE_NOT_FOUND = "Site not found, or this token has no access to it. Call list_sites to see the sites you can use.";

export const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
/** Adds something new. Never deletes or overwrites. */
export const ADDS = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;

export const siteId = z.string().min(1).max(100).describe("Site id from list_sites.");
export const periodShape = {
  period: z.enum(PERIOD_PRESETS as [string, ...string[]]).optional()
    .describe("Time window: 24h (the last 24 hours, by hour), today, yesterday, 7d, 30d or 90d (days in the site's time zone). Default 7d. Ignored when from and to are set."),
  from: z.string().regex(DAY_RE).optional().describe("First day, YYYY-MM-DD in the site's time zone, inclusive. Use together with to."),
  to: z.string().regex(DAY_RE).optional().describe("Last day, YYYY-MM-DD in the site's time zone, inclusive. Ranges longer than 366 days are shortened."),
};
export const limit = z.number().int().min(1).max(MAX_LIMIT).optional().describe(`Rows to return, 1 to ${MAX_LIMIT}. Default 10.`);

export type PeriodArgs = { period?: string; from?: string; to?: string };
export type SiteArgs = PeriodArgs & { site_id: string };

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

/** Part of a whole as a percentage with one decimal; 0 when the whole is 0. */
export const percent = (part: number, total: number) => (total === 0 ? 0 : Math.round((part / total) * 1000) / 10);

export function ok(data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data };
}
export function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Rows with their share of the returned rows' visitors. */
export function withShares<T extends Record<string, unknown>>(rows: BreakdownRow[], label: (key: string) => T) {
  const total = rows.reduce((n, r) => n + r.visitors, 0);
  return rows.map((r) => ({ ...label(r.key), visitors: r.visitors, pageviews: r.pageviews, visitor_share_percent: percent(r.visitors, total) }));
}

export interface ToolDeps {
  principal: Principal;
  reader: AnalyticsReader;
  writer: AnalyticsWriter;
  sites: SiteCatalog;
  logger: Logger;
}

export type ScopedRun<A> = (site: string, period: Period, args: A) => Promise<CallToolResult>;

/** Wraps a site-scoped tool: checks access, parses the period, hides internal errors from the client and logs them. */
export function scopedTool(deps: ToolDeps) {
  const allowed = new Set(deps.principal.siteIds);
  return <A extends SiteArgs>(name: string, run: ScopedRun<A>) =>
    async (args: A): Promise<CallToolResult> => {
      if (!allowed.has(args.site_id)) return fail(SITE_NOT_FOUND);
      const period = toPeriod(args);
      if (typeof period === "string") return fail(period);
      try {
        return await run(args.site_id, period, args);
      } catch (err) {
        deps.logger.error("mcp tool failed", { tool: name, tokenId: deps.principal.tokenId, siteId: args.site_id, error: String(err) });
        return fail("The analytics store could not answer right now. Try again in a moment.");
      }
    };
}

/** Wraps a site-scoped tool that adds something: checks access, turns validation errors into tool errors, hides internal errors. */
export function writeTool(deps: ToolDeps) {
  const allowed = new Set(deps.principal.siteIds);
  return <A extends { site_id: string }, T>(name: string, write: (site: string, args: A) => Promise<WriteResult<T>>, answer: (value: T) => Record<string, unknown>) =>
    async (args: A): Promise<CallToolResult> => {
      if (!allowed.has(args.site_id)) return fail(SITE_NOT_FOUND);
      try {
        const r = await write(args.site_id, args);
        return r.ok ? ok(answer(r.value)) : fail(r.error);
      } catch (err) {
        deps.logger.error("mcp tool failed", { tool: name, tokenId: deps.principal.tokenId, siteId: args.site_id, error: String(err) });
        return fail("LogBeam could not save this right now. Try again in a moment.");
      }
    };
}
