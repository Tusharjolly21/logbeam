import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fail, ok, percent, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

/** Goals and funnels: the conversions the site owner defined in LogBeam. */
export function registerConversionTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);

  server.registerTool(
    "get_goals",
    {
      title: "Goals",
      description:
        "Every goal defined for a site (a page pattern like /pricing or /blog/*, or a custom event name) with its converting visitors, " +
        "conversions and conversion rate (converting visitors / all visitors). Goals cover past traffic too. An empty list means none are set up.",
      inputSchema: { site_id: siteId, ...periodShape },
      annotations: READ_ONLY,
    },
    scoped("get_goals", async (site, period) => {
      const r = await deps.reader.goals(site, period);
      return ok({
        site_id: site,
        period: r.period,
        total_visitors: r.totalVisitors,
        goals: r.goals.map((g) => ({
          goal_id: g.id,
          name: g.name,
          type: g.kind,
          match: g.match,
          visitors: g.visitors,
          conversions: g.conversions,
          // Event-only visitors are not in the pageview total; never report more than 100%.
          conversion_rate_percent: Math.min(100, percent(g.visitors, r.totalVisitors)),
        })),
      });
    }),
  );

  server.registerTool(
    "get_funnels",
    {
      title: "Funnels",
      description:
        "Funnels defined for a site, each with its ordered steps and how many visitors reached every step (in order, within the funnel's " +
        "window: window_days 1 means the same UTC day), the share of the first step that got there, the drop-off from the step before, and " +
        "the average time visitors who finished took from the first step to the last. Pass funnel_id for one funnel.",
      inputSchema: { site_id: siteId, funnel_id: z.string().min(1).max(100).optional().describe("Only this funnel, from an earlier answer."), ...periodShape },
      annotations: READ_ONLY,
    },
    scoped("get_funnels", async (site, period, args: SiteArgs & { funnel_id?: string }) => {
      const r = await deps.reader.funnels(site, period);
      const funnels = args.funnel_id ? r.funnels.filter((f) => f.id === args.funnel_id) : r.funnels;
      if (args.funnel_id && funnels.length === 0) return fail("No funnel with that id on this site. Call get_funnels without funnel_id to list them.");
      return ok({
        site_id: site,
        period: r.period,
        funnels: funnels.map((f) => {
          const first = f.steps[0]?.visitors ?? 0;
          const last = f.steps.at(-1)?.visitors ?? 0;
          return {
            funnel_id: f.id,
            name: f.name,
            window_days: f.windowDays,
            conversion_percent: first === 0 ? null : percent(last, first),
            average_seconds_to_complete: f.avgCompletionMs === null ? null : Math.round(f.avgCompletionMs / 1000),
            steps: f.steps.map((s, i) => ({
              step: i + 1,
              name: s.name,
              type: s.kind,
              match: s.match,
              visitors: s.visitors,
              of_first_step_percent: first === 0 ? null : percent(s.visitors, first),
              dropped_from_previous: i === 0 ? 0 : f.steps[i - 1]!.visitors - s.visitors,
            })),
          };
        }),
      });
    }),
  );
}
