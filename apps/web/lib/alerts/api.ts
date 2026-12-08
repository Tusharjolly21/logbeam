import { randomBytes } from "node:crypto";
import { permissions, type Authenticator, type Logger, type RateLimiter } from "@logbeam/mcp";
import type { SecretBox } from "@logbeam/sites";
import { MAX_ALERTS_PER_SITE, type AlertStore, type TrafficAlert } from "./types";
import { parseAlertInput } from "./validate";

export const MAX_ALERTS_BODY_BYTES = 8 * 1024;

export interface AlertsApiDeps {
  auth: Authenticator;
  store: Pick<AlertStore, "list" | "add">;
  /** Seals Slack and webhook URLs and signing secrets. Null when LOGBEAM_SECRETS_KEY is not set: email alerts only. */
  box: SecretBox | null;
  limiter: RateLimiter;
  logger?: Logger;
}

const json = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const bearer = (req: Request) => /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? null;

/** What the API shows of an alert: never the URL or the secret, only the URL's host. */
const view = (a: TrafficAlert) => ({
  id: a.id,
  site_id: a.siteId,
  kind: a.kind,
  threshold: a.threshold,
  channel: a.channel,
  target: a.targetHint || null,
  created_at: a.createdAt.toISOString(),
  last_fired_at: a.lastFiredAt?.toISOString() ?? null,
});

/**
 * /api/v1/alerts: a site's traffic alerts (lib/alerts/types.ts).
 * - GET ?site_id=: the alerts, oldest first. Tokens that can read.
 * - POST {"kind": "spike" | "drop", "threshold": 500, "channel": "email" | "slack" | "webhook", "target"?: "https://...", "site_id"?}
 *   adds one. Tokens that can make changes. A webhook alert answers its signing secret once, as `signing_secret`.
 * Like every token API it cannot delete. site_id may be left out when the token has one site.
 */
export function createAlertsApi({ auth, store, box, limiter, logger = console }: AlertsApiDeps): (req: Request) => Promise<Response> {
  return async (req) => {
    if (req.method !== "GET" && req.method !== "POST") return json(405, { error: "Use GET to list alerts or POST to add one." }, { allow: "GET, POST" });
    const token = bearer(req);
    const principal = token ? await auth.verify(token) : null;
    if (!principal) return json(401, { error: "Missing or invalid access token. Create one in LogBeam under Settings, AI access." }, { "www-authenticate": 'Bearer realm="LogBeam", error="invalid_token"' });
    const can = permissions(principal.scopes);
    if (req.method === "GET" ? !can.read : !can.write) {
      const need = req.method === "GET" ? "read data" : "make changes";
      return json(403, { error: `This token cannot ${need}. Create a token that can ${need}.` }, { "www-authenticate": 'Bearer error="insufficient_scope"' });
    }
    const wait = limiter.hit(principal.tokenId);
    if (wait > 0) return json(429, { error: "Too many requests. Retry shortly." }, { "retry-after": String(wait) });

    let body: Record<string, unknown> = {};
    if (req.method === "POST") {
      if (Number(req.headers.get("content-length") ?? 0) > MAX_ALERTS_BODY_BYTES) return json(413, { error: "Request body too large." });
      const raw = await req.text();
      if (raw.length > MAX_ALERTS_BODY_BYTES) return json(413, { error: "Request body too large." });
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // answered below
      }
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return json(400, { error: 'Send JSON like {"kind": "spike", "threshold": 500, "channel": "email"}.' });
      body = parsed as Record<string, unknown>;
    }

    const given = req.method === "POST" ? body.site_id : (new URL(req.url).searchParams.get("site_id") ?? undefined);
    const siteId = given === undefined ? (principal.siteIds.length === 1 ? principal.siteIds[0] : undefined) : given;
    if (siteId === undefined) return json(400, { error: "This token has more than one site. Pass site_id." });
    if (typeof siteId !== "string" || !principal.siteIds.includes(siteId)) return json(404, { error: "Site not found, or this token has no access to it." });

    try {
      if (req.method === "GET") return json(200, { alerts: (await store.list(siteId)).map(view) });

      const parsed = parseAlertInput(body);
      if (!parsed.ok) return json(400, { error: parsed.error });
      const { kind, threshold, channel, target } = parsed.value;
      if (channel !== "email" && !box) return json(400, { error: "Slack and webhook alerts need LOGBEAM_SECRETS_KEY on this server. Email alerts work without it." });
      const secret = channel === "webhook" ? `whsec_${randomBytes(24).toString("base64url")}` : null;
      const added = await store.add(siteId, {
        kind,
        threshold,
        channel,
        targetSealed: channel === "email" ? null : box!.seal(target),
        targetHint: channel === "email" ? "" : new URL(target).hostname,
        secretSealed: secret ? box!.seal(secret) : null,
      });
      if (!added.ok) return json(409, { error: `This site has ${MAX_ALERTS_PER_SITE} alerts, as many as it can hold.` });
      return json(201, { alert: view(added.alert), ...(secret ? { signing_secret: secret } : {}) });
    } catch (err) {
      logger.error("alerts api failed", { tokenId: principal.tokenId, siteId, method: req.method, error: String(err) });
      return json(500, { error: "LogBeam could not reach the site's alerts right now. Try again in a moment." });
    }
  };
}
