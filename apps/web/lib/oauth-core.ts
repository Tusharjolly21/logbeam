import type { WorkspaceDirectory } from "@logbeam/access-tokens";
import type { Limiter } from "@logbeam/auth";
import { createOAuthService, MemoryOAuthStore, PostgresOAuthStore, type OAuthService } from "@logbeam/oauth";
import { poolFor } from "./db";
import { appUrl, mcpUrl } from "./mcp-core";

type Env = Record<string, string | undefined>;

/** Where clients read how to sign in to the MCP endpoint (RFC 9728, path-suffixed form). */
export function resourceMetadataUrl(env: Env = process.env): string {
  return `${appUrl(env)}/.well-known/oauth-protected-resource/api/mcp`;
}

/** Postgres when DATABASE_URL is set (db/postgres/025_oauth.sql), memory in demo mode. */
export function createOAuthFromEnv(directory: WorkspaceDirectory, env: Env = process.env): OAuthService {
  const store = env.DATABASE_URL ? new PostgresOAuthStore(poolFor(env.DATABASE_URL)) : env.LOGBEAM_DEMO_DATA === "1" ? new MemoryOAuthStore() : null;
  if (!store) throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return createOAuthService({ store, directory, issuer: appUrl(env), resource: mcpUrl(env) });
}

/**
 * The OAuth endpoints hold no cookies and answer only what the request carries, so any origin may call
 * them; browser-based MCP clients (inspectors, web IDEs) need that.
 */
export const CORS: Readonly<Record<string, string>> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, mcp-protocol-version",
  "access-control-max-age": "86400",
};

export const preflight = () => new Response(null, { status: 204, headers: CORS });

/** Discovery documents: public, cacheable for an hour. */
export function metadataResponse(body: unknown): Response {
  return Response.json(body, { headers: { ...CORS, "cache-control": "public, max-age=3600" } });
}

const noStore = { ...CORS, "cache-control": "no-store", pragma: "no-cache" };

/** Registrations per address per hour. Real clients register once per connection. */
export const REGISTER_LIMIT = 20;

/** POST /api/oauth/register (RFC 7591). */
export async function handleRegister(req: Request, deps: { oauth: Pick<OAuthService, "register">; limiter: Limiter; ip: string }): Promise<Response> {
  if (!(await deps.limiter.allow(deps.ip))) {
    return Response.json({ error: "too_many_requests", error_description: "Too many registrations from this address. Try again in an hour." }, { status: 429, headers: { ...noStore, "retry-after": "3600" } });
  }
  await deps.limiter.fail(deps.ip);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid_client_metadata", error_description: "Send the client metadata as JSON." }, { status: 400, headers: noStore });
  }
  const r = await deps.oauth.register(body);
  return Response.json(r.body, { status: r.ok ? 201 : 400, headers: noStore });
}

/** POST /api/oauth/token. Form-encoded as RFC 6749 says; JSON is accepted too, since some clients send it. */
export async function handleToken(req: Request, deps: { oauth: Pick<OAuthService, "token"> }): Promise<Response> {
  const type = req.headers.get("content-type") ?? "";
  let form: Record<string, string | undefined>;
  try {
    if (type.includes("application/json")) {
      const json: unknown = await req.json();
      form = json && typeof json === "object" ? Object.fromEntries(Object.entries(json).filter(([, v]) => typeof v === "string")) : {};
    } else {
      form = Object.fromEntries(new URLSearchParams(await req.text()));
    }
  } catch {
    return Response.json({ error: "invalid_request", error_description: "Could not read the request body." }, { status: 400, headers: noStore });
  }
  const r = await deps.oauth.token(form);
  return Response.json(r.body, { status: r.ok ? 200 : r.status, headers: noStore });
}

/** The consent page's error messages. */
export const APPROVE_ERRORS = {
  no_sites: "Pick at least one website.",
  unknown_site: "One of the websites no longer exists. Reload and try again.",
  not_allowed: "Viewers can only give read access. Ask an owner or admin for more.",
  too_many: "This workspace has 50 connected apps. Disconnect one under Settings, AI access first.",
} as const;
