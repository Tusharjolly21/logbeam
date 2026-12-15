import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { readTextCapped } from "@logbeam/shared";
import { createMemoryRateLimiter, type RateLimiter } from "./limiter";
import { permissions, type AnalyticsReader, type AnalyticsWriter, type Authenticator, type Logger, type Principal, type SiteCatalog } from "./ports";
import { registerTools } from "./tools/index";

export const MAX_BODY_BYTES = 64 * 1024;
/** JSON-RPC messages in one batched POST. Each counts as one request toward the rate limit. */
export const MAX_BATCH_MESSAGES = 10;

/** What the server tells the model, matching the tools this token gets. */
export function instructions(scopes: readonly string[]): string {
  const can = permissions(scopes);
  const parts = ["LogBeam web analytics for the sites this token was given. Start with list_sites to get site ids."];
  if (can.read) {
    parts.push(
      "get_traffic_overview answers most \"how is my site doing\" questions; get_breakdown splits traffic by country, device, browser, page, source or UTM tag; " +
        "get_goals, get_funnels, get_custom_events, get_revenue, get_ai_traffic, get_recent_visitors and get_notes cover the rest of the dashboard; get_live_visitors says who is on the site right now and where they are going; " +
        "get_google_search reads Google Search Console (searches, Google's AI Overviews and AI Mode) for sites that connected it. " +
        "Days are the site's own calendar days, in the time zone set in its settings (each answer's period.time_zone). Visitors are counted per day and summed over the window (LogBeam does not use cookies, so the same person on two days counts twice).",
    );
  }
  const adds = [can.write && "create_goal and create_funnel", can.notes && "add_note"].filter(Boolean).join(", and ");
  parts.push(
    adds
      ? `${adds} add things everyone in the workspace sees, so ask the user before adding anything they did not ask for. Nothing here can change or delete what exists.`
      : "Nothing here can change data.",
  );
  return parts.join(" ");
}

export interface McpHandlerOptions {
  auth: Authenticator;
  reader: AnalyticsReader;
  /** Used only by tokens with a write scope. */
  writer: AnalyticsWriter;
  sites: SiteCatalog;
  limiter?: RateLimiter;
  logger?: Logger;
  version?: string;
  /**
   * Where OAuth clients find how to sign in (RFC 9728 protected resource metadata). When set, a 401
   * points at it, so Claude.ai and other clients can start the sign-in flow on their own.
   */
  resourceMetadataUrl?: string;
}

/** Builds one MCP server bound to a principal. Exposed for in-process use and tests. */
export function createAnalyticsServer(principal: Principal, opts: Pick<McpHandlerOptions, "reader" | "writer" | "sites" | "logger" | "version">): McpServer {
  const server = new McpServer({ name: "logbeam", title: "LogBeam Analytics", version: opts.version ?? "0.1.0" }, { instructions: instructions(principal.scopes) });
  registerTools(server, { principal, reader: opts.reader, writer: opts.writer, sites: opts.sites, logger: opts.logger ?? console });
  return server;
}

function jsonError(status: number, message: string, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message }, id: null }), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function bearer(req: Request): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "");
  return m?.[1] ?? null;
}

/** RFC 6750 challenge: no error code when no token was sent, invalid_token when one was refused. */
export function challenge(tokenSent: boolean, resourceMetadataUrl?: string): string {
  const parts = ['Bearer realm="LogBeam"'];
  if (resourceMetadataUrl) parts.push(`resource_metadata="${resourceMetadataUrl}"`, 'scope="analytics:read"');
  if (tokenSent) parts.push('error="invalid_token"');
  return parts.join(", ");
}

/**
 * Streamable HTTP endpoint (stateless, JSON responses) using web-standard Request/Response,
 * so it mounts in a Next.js route handler, a Worker or any fetch-style server.
 * Every request carries `Authorization: Bearer lb_at_…`; there are no sessions to hijack.
 */
export function createMcpHandler(opts: McpHandlerOptions): (req: Request) => Promise<Response> {
  const limiter = opts.limiter ?? createMemoryRateLimiter();
  const logger = opts.logger ?? console;

  return async (req) => {
    if (req.method !== "POST") return jsonError(405, "Method not allowed. This server is stateless: send JSON-RPC with POST.", { allow: "POST" });

    const token = bearer(req);
    const principal = token ? await opts.auth.verify(token) : null;
    if (!principal) {
      return jsonError(401, "Missing or invalid access token. Sign in when your app asks, or create a token in LogBeam under Settings → AI access.", {
        "www-authenticate": challenge(token !== null, opts.resourceMetadataUrl),
      });
    }
    const can = permissions(principal.scopes);
    if (!can.read && !can.notes) {
      return jsonError(403, "This token cannot do anything right now. Its creator may no longer be allowed to change this workspace's sites.", {
        "www-authenticate": 'Bearer error="insufficient_scope"',
      });
    }

    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return jsonError(429, "Too many requests. Slow down and retry shortly.", { "retry-after": String(wait) });

    const body = await readTextCapped(req, MAX_BODY_BYTES);
    if (body === null) return jsonError(413, "Request body too large.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return new Response(JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }), { status: 400, headers: { "content-type": "application/json" } });
    }
    // A JSON-RPC batch runs every message in it, so each one counts toward the rate limit, not just the POST.
    if (Array.isArray(parsed)) {
      if (parsed.length > MAX_BATCH_MESSAGES) return jsonError(413, `Send at most ${MAX_BATCH_MESSAGES} messages in one batch.`);
      for (let i = 1; i < parsed.length; i++) {
        const more = limiter.hit(principal.tokenId);
        if (more > 0) return jsonError(429, "Too many requests. Slow down and retry shortly.", { "retry-after": String(more) });
      }
    }

    const server = createAnalyticsServer(principal, { ...opts, logger });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    try {
      await server.connect(transport);
      return await transport.handleRequest(req, { parsedBody: parsed });
    } catch (err) {
      logger.error("mcp request failed", { tokenId: principal.tokenId, error: String(err) });
      return jsonError(500, "Internal error.");
    } finally {
      await server.close();
    }
  };
}
