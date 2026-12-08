import type { CollectorDeps, Site } from "./collect";

const BEARER_RE = /^Bearer\s+(\S+)$/i;
export const MAX_SERVER_BODY_BYTES = 256 * 1024;

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });
}

export type ServerKeyCheck = { ok: true; site: Pick<Site, "id" | "mode"> } | { ok: false; response: Response };

/**
 * Checks a server-to-server request: POST, `Authorization: Bearer <the site's secret server key>`
 * (shown as the revenue key in site settings), and a site in Product mode, the only mode where the
 * browser's anonymous id is stable enough to tie server data to visits. No CORS headers on purpose:
 * browsers must never hold this key.
 */
export async function checkServerKey(request: Request, deps: CollectorDeps, purpose: string): Promise<ServerKeyCheck> {
  const fail = (response: Response): ServerKeyCheck => ({ ok: false, response });
  if (!deps.getRevenueSite) return fail(json(404, { error: "not_found" }));
  if (request.method !== "POST") return fail(json(405, { error: "method_not_allowed" }, { allow: "POST" }));
  const secret = BEARER_RE.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  let site: Pick<Site, "id" | "mode"> | null = null;
  try {
    site = secret ? await deps.getRevenueSite(secret) : null;
  } catch {
    return fail(json(503, { error: "site_lookup_unavailable" }, { "retry-after": "5" }));
  }
  if (!site) return fail(json(401, { error: "invalid_revenue_key" }, { "www-authenticate": "Bearer" }));
  if (site.mode !== "product") {
    return fail(json(400, { error: `${purpose}_needs_product_mode`, detail: "Switch this site to Product mode so server data can be tied to visitors." }));
  }
  return { ok: true, site };
}

/** Reads a JSON body up to the size cap. */
export async function readJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; response: Response }> {
  const text = await request.text();
  if (text.length > MAX_SERVER_BODY_BYTES) return { ok: false, response: json(413, { error: "payload_too_large" }) };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, response: json(400, { error: "invalid_json" }) };
  }
}
