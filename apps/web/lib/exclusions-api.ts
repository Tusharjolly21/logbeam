import { permissions, type Authenticator, type Logger, type RateLimiter } from "@logbeam/mcp";
import { parseExclusion, type ExclusionStore, type SiteExclusion } from "@logbeam/sites";

export const MAX_EXCLUSIONS_BODY_BYTES = 4 * 1024;

export interface ExclusionsApiDeps {
  auth: Authenticator;
  store: Pick<ExclusionStore, "list" | "add">;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

const view = (e: SiteExclusion) => ({ id: e.id, site_id: e.siteId, kind: e.kind, value: e.value, created_at: e.createdAt.toISOString() });

const ALLOW = "GET, POST";

/**
 * /api/v1/exclusions: a site's exclusion rules, the traffic the collector drops before storing it
 * (packages/sites/src/exclusions.ts). For scripts, e.g. an office network that changes address.
 * - GET ?site_id=: the rules, oldest first. Needs a token that can read.
 * - POST {"kind": "ip" | "path" | "country" | "hostname", "value": "...", "site_id"?}: adds one rule.
 *   Answers 201, or 200 with the rule already there, so a retried step never adds it twice.
 * Adding needs a token that can make changes. Like every token API, it cannot delete: rules are removed in the
 * site's settings. site_id may be left out when the token has one site.
 * Rules apply from the moment they reach the collector (within its site cache time); past data is not changed.
 */
export function createExclusionsApi({ auth, store, limiter, logger = console }: ExclusionsApiDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== "GET" && req.method !== "POST") return json(405, { error: "Use GET to list rules or POST to add one." }, { allow: ALLOW });

    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) {
      return json(401, { error: "Missing or invalid access token. Create one in LogBeam under Settings, AI access." }, { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    }
    const can = permissions(principal.scopes);
    if (req.method === "GET" ? !can.read : !can.write) {
      const need = req.method === "GET" ? "read data" : "make changes";
      return json(403, { error: `This token cannot ${need}. Create a token that can ${need}.` }, { "www-authenticate": 'Bearer error="insufficient_scope"' });
    }
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return json(429, { error: "Too many requests. Retry shortly." }, { "retry-after": String(wait) });

    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_EXCLUSIONS_BODY_BYTES) return json(413, { error: "Request body too large." });
      const raw = await req.text();
      if (raw.length > MAX_EXCLUSIONS_BODY_BYTES) return json(413, { error: "Request body too large." });
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return json(400, { error: 'Send JSON like {"kind": "ip", "value": "203.0.113.7"}.' });
      body = parsed as Record<string, unknown>;
    }

    const given = req.method === "POST" ? body.site_id : (new URL(req.url).searchParams.get("site_id") ?? undefined);
    const siteId = given === undefined ? (principal.siteIds.length === 1 ? principal.siteIds[0] : undefined) : given;
    if (siteId === undefined) return json(400, { error: "This token has more than one site. Pass site_id." });
    if (typeof siteId !== "string" || !principal.siteIds.includes(siteId)) return json(404, { error: "Site not found, or this token has no access to it." });

    try {
      if (req.method === "GET") return json(200, { exclusions: (await store.list(siteId)).map(view) });

      const parsed = parseExclusion(body.kind, body.value);
      if (!parsed.ok) return json(400, { error: parsed.error });
      const added = await store.add(siteId, parsed.value);
      if (added.ok) return json(201, { exclusion: view(added.exclusion), created: true });
      if (added.error === "limit") return json(409, { error: "This site has as many rules as it can hold. Remove one first." });
      const existing = (await store.list(siteId)).find((e) => e.kind === parsed.value.kind && e.value === parsed.value.value);
      // The duplicate was removed between the two calls: ask for a retry rather than invent a rule.
      return existing ? json(200, { exclusion: view(existing), created: false }) : json(409, { error: "The rule changed while saving. Try again." });
    } catch (err) {
      logger.error("exclusions api failed", { tokenId: principal.tokenId, siteId, method: req.method, error: String(err) });
      return json(500, { error: "LogBeam could not reach the site's rules right now. Try again in a moment." });
    }
  };
}
