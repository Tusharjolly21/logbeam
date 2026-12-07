import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fail, limit, ok, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

const name = z.string().min(1).max(200);

/** Custom events sent with track(name, props). */
export function registerEventTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_custom_events",
    {
      title: "Custom events",
      description:
        "Custom events a site sends with track(name, properties). Without event: event names with counts and unique visitors. " +
        "With event: the property keys seen on that event. With event and property: that property's values with counts " +
        "(\"(not set)\" when an event lacks it).",
      inputSchema: {
        site_id: siteId,
        event: name.optional().describe("An event name from an earlier answer."),
        property: name.optional().describe("A property key of that event."),
        ...periodShape,
        limit,
      },
      annotations: READ_ONLY,
    },
    scoped("get_custom_events", async (site, period, args: SiteArgs & { event?: string; property?: string; limit?: number }) => {
      const n = args.limit ?? 10;
      if (args.property && !args.event) return fail("Pass event together with property.");
      if (!args.event) {
        const r = await deps.reader.events(site, period, n);
        return ok({ site_id: site, period: r.period, events: r.rows.map((e) => ({ event: e.key, events: e.events, visitors: e.visitors })) });
      }
      if (!args.property) {
        const r = await deps.reader.eventPropertyKeys(site, period, args.event, n);
        return ok({ site_id: site, period: r.period, event: args.event, properties: r.keys });
      }
      const r = await deps.reader.eventPropertyValues(site, period, args.event, args.property, n);
      return ok({
        site_id: site,
        period: r.period,
        event: args.event,
        property: args.property,
        values: r.rows.map((v) => ({ value: v.key === "" ? "(not set)" : v.key, events: v.events, visitors: v.visitors })),
      });
    }),
  );
}
