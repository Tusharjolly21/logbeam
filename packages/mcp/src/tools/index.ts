import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAiTools } from "./ai";
import { registerConversionTools } from "./conversions";
import { registerEventTools } from "./events";
import { registerRevenueTools } from "./revenue";
import type { ToolDeps } from "./shared";
import { registerTrafficTools } from "./traffic";
import { registerVisitorTools } from "./visitors";

export { change, MAX_LIMIT, SITE_NOT_FOUND, toPeriod, type ToolDeps } from "./shared";
export { toMajor } from "./revenue";

/** Registers every read-only analytics tool, each bound to what the principal may see. */
export function registerTools(server: McpServer, deps: ToolDeps): void {
  registerTrafficTools(server, deps);
  registerAiTools(server, deps);
  registerConversionTools(server, deps);
  registerEventTools(server, deps);
  registerRevenueTools(server, deps);
  registerVisitorTools(server, deps);
}
