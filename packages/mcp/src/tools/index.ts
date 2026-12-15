import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { permissions } from "../ports";
import { registerAiTools } from "./ai";
import { registerConversionTools } from "./conversions";
import { registerEventTools } from "./events";
import { registerLiveTools } from "./live";
import { registerNoteReadTools, registerNoteWriteTools } from "./notes";
import { registerRevenueTools } from "./revenue";
import { registerSearchTools } from "./search";
import { registerSetupTools } from "./setup";
import type { ToolDeps } from "./shared";
import { registerSiteTools } from "./sites";
import { registerTrafficTools } from "./traffic";
import { registerVisitorTools } from "./visitors";

export { change, MAX_LIMIT, SITE_NOT_FOUND, toPeriod, type ToolDeps } from "./shared";
export { toMajor } from "./revenue";
export { MAX_NOTE_TEXT } from "./notes";
export { MAX_FUNNEL_STEPS } from "./setup";
export { liveJourneys, LIVE_FEED_LIMIT, MAX_JOURNEYS, type Journey, type JourneyStep, type Move } from "./live";

/**
 * Registers the tools the principal's scopes allow, each bound to its sites. A tool the token may
 * not use is not registered at all, so clients never see it. No tool deletes or changes existing data.
 */
export function registerTools(server: McpServer, deps: ToolDeps): void {
  const can = permissions(deps.principal.scopes);
  registerSiteTools(server, deps);
  if (can.read) {
    registerTrafficTools(server, deps);
    registerAiTools(server, deps);
    registerConversionTools(server, deps);
    registerEventTools(server, deps);
    registerRevenueTools(server, deps);
    registerVisitorTools(server, deps);
    registerLiveTools(server, deps);
    registerNoteReadTools(server, deps);
    registerSearchTools(server, deps);
  }
  if (can.write) registerSetupTools(server, deps);
  if (can.notes) registerNoteWriteTools(server, deps);
}
