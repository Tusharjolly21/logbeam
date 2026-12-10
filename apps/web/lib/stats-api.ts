import { ATTRIBUTIONS, DIMENSIONS, MAX_LIMIT, permissions, toPeriod, type Attribution, type Authenticator, type BreakdownDimension, type Logger, type Period, type RateLimiter, type SiteCatalog } from "@logbeam/mcp";
import type { FilteredAnalyticsReader } from "./mcp-core";
import { FILTER_DIMENSIONS, isFilterParam, MAX_FILTERS, parseFilters } from "./stats/filters";

/**
 * The public Stats API: read-only JSON reports for scripts, internal dashboards and spreadsheets, like
 * Plausible's and Fathom's. Same numbers as the dashboard and the MCP tools (one reader, the dashboard's queries).
 *
 *   GET /api/v1/sites                     the sites the token can see
 *   GET /api/v1/stats/overview            visitors, page views, visits, bounce rate, visit duration, with the
 *                                         previous period and a time series
 *   GET /api/v1/stats/breakdown?dimension=page|entry_page|exit_page|source|utm_source|utm_medium|utm_campaign|country|device|browser|os|hostname
 *   GET /api/v1/stats/goals | funnels | visitors
 *   GET /api/v1/stats/events[?event=signup[&property=plan]]
 *   GET /api/v1/stats/revenue[?by=source|landing|campaign]
 *
 * Every stats report takes site_id (optional for one-site tokens), period=24h|today|yesterday|7d|30d|90d (default 7d)
 * or from=YYYY-MM-DD&to=YYYY-MM-DD in the site's time zone, and limit (1 to 100, default 10) where it lists rows.
 * overview and breakdown also take the dashboard's filters: f_<dimension>=value (is), fn_ (is not),
 * fc_ (contains) and fnc_ (does not contain), e.g. f_country=IN&fc_page=/blog. Auth: a bearer access token that
 * can read (Settings > AI access).
 */
export const STATS_REPORTS = ["overview", "breakdown", "goals", "funnels", "events", "revenue", "visitors"] as const;
export type StatsReport = (typeof STATS_REPORTS)[number];

export interface StatsApiDeps {
  auth: Authenticator;
  reader: FilteredAnalyticsReader;
  sites: SiteCatalog;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const err = (status: number, error: string, headers: Record<string, string> = {}) => json(status, { error }, headers);

const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

/** camelCase keys to snake_case, deeply, so every answer reads the same way. */
export function snake(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(snake);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), snake(v)]));
}

/** Percent change with one decimal, null when there is nothing to compare with. */
const change = (current: number, previous: number) => (previous === 0 ? null : Math.round(((current - previous) / previous) * 1000) / 10);
const metric = (value: number, previous: number) => ({ value, previous, change: change(value, previous) });
/** Share with one decimal; null when the whole is 0 (a rate over nothing is not 0%). */
const rate = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 1000) / 10);

/**
 * The dashboard's filter parser skips what it does not understand, which is right for a link but would silently
 * answer unfiltered numbers to a script with a typo. The API refuses those instead.
 */
function checkFilters(q: Record<string, string>): string | null {
  const keys = Object.keys(q).filter((k) => /^(f|fn|fc|fnc)_/.test(k));
  const unknown = keys.find((k) => !isFilterParam(k));
  if (unknown) return `Unknown filter ${unknown}. Filters are f_, fn_, fc_ or fnc_ followed by one of: ${FILTER_DIMENSIONS.join(", ")}, or prop.<property name> for a custom event property; f_visitor and fn_visitor take new or returning.`;
  if (keys.length > MAX_FILTERS) return `Use at most ${MAX_FILTERS} filters.`;
  const bad = keys.find((k) => !q[k]!.trim() || q[k]!.length > 512);
  return bad ? `Filter ${bad} needs a value of 1 to 512 characters ((none) matches an empty value).` : null;
}

/** One handler for every report; `report` is the last path segment ("sites" for /api/v1/sites). */
export function createStatsApi({ auth, reader, sites, limiter, logger = console }: StatsApiDeps): (req: Request, report: string) => Promise<Response> {
  return async (req, report) => {
    if (req.method !== "GET") return err(405, "The Stats API is read-only. Use GET.", { allow: "GET" });

    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) return err(401, "Missing or invalid access token. Create one in LogBeam under Settings, AI access.", { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    if (!permissions(principal.scopes).read) return err(403, "This token cannot read data. Create a token that can read.", { "www-authenticate": 'Bearer error="insufficient_scope"' });
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return err(429, "Too many requests. Retry shortly.", { "retry-after": String(wait) });

    const q = Object.fromEntries(new URL(req.url).searchParams);
    try {
      if (report === "sites") {
        const allowed = new Set(principal.siteIds);
        const list = (await sites.listForWorkspace(principal.workspaceId)).filter((s) => allowed.has(s.id));
        return json(200, { sites: list });
      }
      if (!(STATS_REPORTS as readonly string[]).includes(report)) return err(404, `Unknown report. Use one of: ${STATS_REPORTS.join(", ")}.`);

      const siteId = q.site_id ?? (principal.siteIds.length === 1 ? principal.siteIds[0] : undefined);
      if (siteId === undefined) return err(400, "This token has more than one site. Pass site_id (see /api/v1/sites).");
      if (!principal.siteIds.includes(siteId)) return err(404, "Site not found, or this token has no access to it.");

      if (q.period !== undefined && !["24h", "today", "yesterday", "7d", "30d", "90d"].includes(q.period)) return err(400, "period must be 24h, today, yesterday, 7d, 30d or 90d.");
      for (const day of [q.from, q.to]) if (day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return err(400, "Pass from and to as YYYY-MM-DD.");
      const period = toPeriod(q);
      if (typeof period === "string") return err(400, period);
      const limit = q.limit === undefined ? 10 : Number(q.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return err(400, `limit must be a whole number from 1 to ${MAX_LIMIT}.`);
      const filterError = checkFilters(q);
      if (filterError) return err(400, filterError);
      const filters = parseFilters(q);
      if (filters.length > 0 && report !== "overview" && report !== "breakdown") return err(400, "Filters work on overview and breakdown.");

      const body = await run(report as StatsReport, siteId, period, limit, q, filters);
      return typeof body === "string" ? err(400, body) : json(200, snake({ site_id: siteId, ...body }));
    } catch (e) {
      logger.error("stats api failed", { tokenId: principal.tokenId, report, error: String(e) });
      return err(500, "The analytics store could not answer right now. Try again in a moment.");
    }
  };

  /** A report's body, or an error message for a bad parameter. */
  async function run(report: StatsReport, siteId: string, period: Period, limit: number, q: Record<string, string>, filters: ReturnType<typeof parseFilters>): Promise<Record<string, unknown> | string> {
    switch (report) {
      case "overview": {
        const r = await reader.overview(siteId, period, filters);
        const e = r.engagement;
        const p = r.previousEngagement;
        return {
          period: r.period,
          results: {
            visitors: metric(r.current.visitors, r.previous.visitors),
            pageviews: metric(r.current.pageviews, r.previous.pageviews),
            visits: metric(e.sessions, p.sessions),
            bounceRate: { value: rate(e.bounces, e.sessions), previous: rate(p.bounces, p.sessions) },
            visitDurationSeconds: { value: e.medianDurationSeconds, previous: p.medianDurationSeconds },
          },
          series: r.series,
        };
      }
      case "breakdown": {
        const dimension = q.dimension ?? "page";
        if (!(DIMENSIONS as readonly string[]).includes(dimension)) return `dimension must be one of: ${DIMENSIONS.join(", ")}.`;
        const r = await reader.breakdown(siteId, period, dimension as BreakdownDimension, limit, filters);
        return { period: r.period, dimension, rows: r.rows.map(({ key, visitors, pageviews }) => ({ value: key, visitors, pageviews })) };
      }
      case "goals": {
        const r = await reader.goals(siteId, period);
        return { period: r.period, totalVisitors: r.totalVisitors, goals: r.goals.map((g) => ({ ...g, conversionRate: rate(g.visitors, r.totalVisitors) })) };
      }
      case "funnels":
        return { ...(await reader.funnels(siteId, period)) };
      case "events": {
        if (q.property !== undefined && !q.event) return "Pass event together with property.";
        if (q.event && q.property) {
          const r = await reader.eventPropertyValues(siteId, period, q.event, q.property, limit);
          return { period: r.period, event: q.event, property: q.property, rows: r.rows.map(({ key, events, visitors }) => ({ value: key, events, visitors })) };
        }
        if (q.event) {
          const r = await reader.eventPropertyKeys(siteId, period, q.event, limit);
          return { period: r.period, event: q.event, properties: r.keys };
        }
        const r = await reader.events(siteId, period, limit);
        return { period: r.period, rows: r.rows.map(({ key, events, visitors }) => ({ name: key, events, visitors })) };
      }
      case "revenue": {
        const by = q.by ?? "source";
        if (!(ATTRIBUTIONS as readonly string[]).includes(by)) return `by must be one of: ${ATTRIBUTIONS.join(", ")}.`;
        return { by, ...(await reader.revenue(siteId, period, by as Attribution, limit)) };
      }
      case "visitors":
        return { ...(await reader.visitors(siteId, period, limit)) };
    }
  }
}
