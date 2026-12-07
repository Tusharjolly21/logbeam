import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { fail, ok, READ_ONLY, type ToolDeps } from "./shared";

/** list_sites: every token can call it, since every other tool needs a site id. */
export function registerSiteTools(server: McpServer, { principal, sites, logger }: ToolDeps): void {
  const allowed = new Set(principal.siteIds);
  server.registerTool(
    "list_sites",
    {
      title: "List sites",
      description: "Lists the websites this connection can use, with their ids. Call this first to get a site_id.",
      annotations: READ_ONLY,
    },
    async () => {
      try {
        const all = await sites.listForWorkspace(principal.workspaceId);
        return ok({ sites: all.filter((s) => allowed.has(s.id)).map((s) => ({ site_id: s.id, name: s.name, domain: s.domain })) });
      } catch (err) {
        logger.error("mcp tool failed", { tool: "list_sites", tokenId: principal.tokenId, error: String(err) });
        return fail("Could not load sites right now. Try again in a moment.");
      }
    },
  );
}
