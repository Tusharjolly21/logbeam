import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SearchConsoleGap, SearchFigures, SearchFiguresRow } from "../ports";
import { change, limit, ok, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

/** What each missing step means, for the assistant to tell the person. */
export const SEARCH_CONSOLE_NEXT_STEP: Record<SearchConsoleGap, string> = {
  not_connected: "Google Search Console is not connected for this site. Connect it in LogBeam: Site settings, Search Console, Connect Google.",
  choose_property: "Google is connected, but no Search Console property is chosen for this site yet. Choose one in Site settings, Search Console.",
  needs_reconnecting: "Google access for this site was removed or expired. Reconnect it in Site settings, Search Console.",
  not_available: "This LogBeam install is not set up to connect to Google.",
};

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

function figures(f: SearchFigures) {
  return {
    clicks: f.clicks,
    impressions: f.impressions,
    click_rate_percent: f.ctr === null ? null : round(f.ctr * 100, 2),
    average_position: f.position === null ? null : round(f.position, 1),
  };
}

const rows = (name: string, list: SearchFiguresRow[], n: number) => list.slice(0, n).map((r) => ({ [name]: r.key, ...figures(r) }));

/** Google Search Console: searches, pages, countries and devices, with Google's AI answers beside regular results. */
export function registerSearchTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_google_search",
    {
      title: "Google search (Search Console)",
      description:
        "How a site does on Google, read live from its Google Search Console: clicks, impressions, click rate and average position " +
        "(1 = top), with the change against the previous period, and the top searches people typed, pages, countries and devices. " +
        "ai_answers covers Google's AI Overviews and AI Mode together (Google does not split them and gives no position or searches for them): " +
        "how often your pages were a source in an AI answer, the clicks those sent, their share of all Google impressions, and the pages used. " +
        "regular_results is everything else. Days follow Google's clock (Pacific Time) and the last two or three days are still coming in, " +
        "so prefer 7d or longer. AI numbers start on 2026-05-18. When status is not connected, next_step says what the person has to do.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: { ...READ_ONLY, openWorldHint: true },
    },
    scoped("get_google_search", async (site, period, args: SiteArgs & { limit?: number }) => {
      const n = args.limit ?? 10;
      const r = await deps.reader.googleSearch(site, period, n);
      if (r.status !== "connected") return ok({ site_id: site, status: r.status, next_step: SEARCH_CONSOLE_NEXT_STEP[r.status] });
      const ai = r.ai;
      const regular = ai && { clicks: Math.max(0, r.totals.clicks - ai.totals.clicks), impressions: Math.max(0, r.totals.impressions - ai.totals.impressions) };
      return ok({
        site_id: site,
        status: "connected",
        property: r.property,
        days: r.days,
        previous_days: r.previousDays,
        still_coming_in_from: r.incompleteFrom,
        google_search: {
          current: figures(r.totals),
          previous: figures(r.previous),
          change_percent: { clicks: change(r.totals.clicks, r.previous.clicks), impressions: change(r.totals.impressions, r.previous.impressions) },
        },
        ai_answers: ai && {
          current: { clicks: ai.totals.clicks, impressions: ai.totals.impressions, click_rate_percent: figures(ai.totals).click_rate_percent },
          previous: { clicks: ai.previous.clicks, impressions: ai.previous.impressions },
          change_percent: { clicks: change(ai.totals.clicks, ai.previous.clicks), impressions: change(ai.totals.impressions, ai.previous.impressions) },
          share_of_google_impressions_percent: r.totals.impressions > 0 ? round((ai.totals.impressions / r.totals.impressions) * 100, 1) : null,
          counted_from: ai.partial ? "2026-05-18" : r.days.start,
          pages: ai.pages.slice(0, n).map((p) => ({ page: p.key, clicks: p.clicks, impressions: p.impressions })),
        },
        regular_results: regular && { ...regular, click_rate_percent: regular.impressions > 0 ? round((regular.clicks / regular.impressions) * 100, 2) : null },
        searches: rows("search", r.queries, n),
        pages: rows("page", r.pages, n),
        countries: rows("country", r.countries, n),
        devices: rows("device", r.devices, n),
      });
    }),
  );
}
