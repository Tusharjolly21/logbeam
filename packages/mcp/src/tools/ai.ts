import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { change, limit, ok, percent, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

/** Visits sent by AI assistants, and AI bots that fetched the site. */
export function registerAiTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_ai_traffic",
    {
      title: "AI traffic",
      description:
        "How AI shows up for a site. referrals: visitors who arrived from an AI assistant (ChatGPT, Perplexity, Claude, Gemini, Copilot...), " +
        "by assistant, with their share of all visitors. crawlers: requests from AI bots (OpenAI, Anthropic, Google...) by bot and page, with why " +
        "they fetched it (fetch = answering a user right now, indexing, training, general). Crawlers do not run JavaScript, so crawler numbers " +
        "need the site's server to report requests to LogBeam (Site settings, AI crawlers); 0 requests usually means that is not set up. " +
        "crawlers is null when this LogBeam install does not track crawlers.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_ai_traffic", async (site, period, args: SiteArgs & { limit?: number }) => {
      const n = args.limit ?? 10;
      const [ref, bots] = await Promise.all([deps.reader.aiReferrals(site, period, n), deps.reader.aiCrawlers(site, period, n)]);
      const aiVisitors = ref.rows.reduce((s, r) => s + r.visitors, 0);
      return ok({
        site_id: site,
        period: ref.period,
        referrals: {
          visitors: aiVisitors,
          share_of_all_visitors_percent: percent(aiVisitors, ref.totalVisitors),
          assistants: ref.rows.map((r) => ({ source: r.key, visitors: r.visitors, pageviews: r.pageviews })),
        },
        crawlers: bots && {
          requests: bots.requests,
          change_percent: change(bots.requests, bots.previousRequests),
          pages: bots.pages,
          providers: bots.providers,
          top: bots.rows.map((r) => ({ provider: r.provider, crawler: r.crawler, purpose: r.purpose, path: r.path, requests: r.requests, last_seen: r.lastSeen })),
        },
      });
    }),
  );
}
