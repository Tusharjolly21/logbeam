import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { FunnelSummary, GoalInput, GoalSummary } from "../ports";
import { ADDS, siteId, writeTool, type ToolDeps } from "./shared";

export const MAX_FUNNEL_STEPS = 8;

const kind = z.enum(["page", "event"]).describe('"page" to match visits to a path, "event" to match a custom event by name.');
const match = z
  .string()
  .min(1)
  .max(200)
  .describe('For page: a path like /pricing, /blog/* (one segment) or /docs/** (any depth). For event: the exact event name, like signup.');
const name = z.string().min(1).max(80);

const goalOut = (g: GoalSummary) => ({ goal_id: g.id, name: g.name, kind: g.kind, match: g.match });
const funnelOut = (f: FunnelSummary) => ({ funnel_id: f.id, name: f.name, steps: f.steps });

/** create_goal and create_funnel. Both only add: existing goals and funnels cannot be changed or deleted here. */
export function registerSetupTools(server: McpServer, deps: ToolDeps): void {
  const write = writeTool(deps);

  server.registerTool(
    "create_goal",
    {
      title: "Create goal",
      description:
        "Adds a conversion goal: a visit to a page pattern or a custom event. Conversions are counted from past traffic too, so " +
        "get_goals shows results straight away. Check get_goals first so you do not add one that exists, and ask the user before adding " +
        "unless they asked for it. Goals cannot be edited or deleted through this connection.",
      inputSchema: { site_id: siteId, kind, match, name: name.optional().describe("Shown on the dashboard. Default made from the match.") },
      annotations: ADDS,
    },
    write(
      "create_goal",
      (site, args: GoalInput & { site_id: string }) => deps.writer.createGoal(site, { kind: args.kind, match: args.match, name: args.name }),
      (g) => ({ goal: goalOut(g) }),
    ),
  );

  server.registerTool(
    "create_funnel",
    {
      title: "Create funnel",
      description:
        `Adds a funnel: 2 to ${MAX_FUNNEL_STEPS} steps in order, each a page pattern or custom event, counted per visitor and day. ` +
        "Steps do not need to be saved goals. Check get_funnels first so you do not add one that exists, and ask the user before adding " +
        "unless they asked for it. Funnels cannot be edited or deleted through this connection.",
      inputSchema: {
        site_id: siteId,
        name: name.describe("Funnel name, unique on the site."),
        steps: z
          .array(z.object({ kind, match, name: name.optional().describe("Step label. Default made from the match.") }))
          .min(2)
          .max(MAX_FUNNEL_STEPS)
          .describe("Steps in the order visitors take them."),
      },
      annotations: ADDS,
    },
    write(
      "create_funnel",
      (site, args: { site_id: string; name: string; steps: GoalInput[] }) => deps.writer.createFunnel(site, { name: args.name, steps: args.steps }),
      (f) => ({ funnel: funnelOut(f) }),
    ),
  );
}
