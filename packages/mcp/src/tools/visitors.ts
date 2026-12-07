import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { limit, ok, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

/** Recent visitors, as the Visitors page lists them. */
export function registerVisitorTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_recent_visitors",
    {
      title: "Recent visitors",
      description:
        "The most recently active visitors of a site in a window: when they were first and last seen, pageviews and custom events, " +
        "the page they landed on and where they came from, country, device, browser and OS. Visitor ids are opaque; on sites in " +
        "private mode they change every day, so one person on two days shows as two visitors.",
      inputSchema: { site_id: siteId, ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_recent_visitors", async (site, period, args: SiteArgs & { limit?: number }) => {
      const r = await deps.reader.visitors(site, period, args.limit ?? 10);
      return ok({
        site_id: site,
        period: r.period,
        visitors: r.visitors.map((v) => ({
          visitor_id: v.visitorId,
          first_seen: v.firstSeen,
          last_seen: v.lastSeen,
          pageviews: v.pageviews,
          events: v.events,
          entry_page: v.entryPath,
          source: v.entryReferrer === "" ? "(direct)" : v.entryReferrer,
          country: v.country,
          device: v.device,
          browser: v.browser,
          os: v.os,
        })),
      });
    }),
  );
}
