import { revenueEventId, revenueProps, validateRevenueBatch, type IncomingRevenueEvent } from "@logbeam/shared";
import type { CollectorDeps, EventRow, Site } from "./collect";

const MAX_BODY_BYTES = 256 * 1024;
const BEARER_RE = /^Bearer\s+(\S+)$/i;

/** The stored row for a checked purchase or refund. Shared by POST /v1/revenue and the provider webhooks, so both count a payment the same way. */
export async function revenueRow(siteId: string, e: IncomingRevenueEvent, now: Date): Promise<EventRow> {
  return {
    event_id: await revenueEventId(siteId, e),
    site_id: siteId,
    ts: (e.occurred_at ? new Date(e.occurred_at) : now).toISOString(),
    type: e.type,
    name: e.type,
    host: "",
    path: "",
    referrer: "",
    utm: {},
    country: "",
    device: "",
    browser: "",
    os: "",
    visitor_id: e.anonymous_id ?? "",
    session_id: "",
    user_id: e.user_id ?? "",
    props: revenueProps(e),
  };
}

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });
}

/**
 * POST /v1/revenue
 * Server to server: `Authorization: Bearer lb_rev_…` with the site's secret revenue key, and a body
 * { events: [{ type: "purchase" | "refund", order_id, amount_cents, currency, anonymous_id?, user_id?, occurred_at?, refund_id?, props? }] }.
 * No CORS headers on purpose: browsers must never hold this key. Sending the same payment again is
 * safe, because the event id comes from the order, so it is stored and counted once.
 * Revenue needs Product mode: only there does the browser's anonymous id stay stable, which is what ties a payment to the visits before it.
 */
export async function handleRevenue(request: Request, deps: CollectorDeps): Promise<Response> {
  if (!deps.getRevenueSite) return json(404, { error: "not_found" });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { allow: "POST" });

  const secret = BEARER_RE.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  let site: Pick<Site, "id" | "mode"> | null = null;
  try {
    site = secret ? await deps.getRevenueSite(secret) : null;
  } catch {
    return json(503, { error: "site_lookup_unavailable" }, { "retry-after": "5" });
  }
  if (!site) return json(401, { error: "invalid_revenue_key" }, { "www-authenticate": "Bearer" });
  if (site.mode !== "product") {
    return json(400, { error: "revenue_needs_product_mode", detail: "Switch this site to Product mode so payments can be tied to visitors." });
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json(413, { error: "payload_too_large" });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const now = (deps.now ?? (() => new Date()))();
  const batch = validateRevenueBatch(parsed, now);
  if (!batch.ok) return json(400, { error: "invalid_batch", detail: batch.error });

  const rows = await Promise.all(batch.value.events.map((e) => revenueRow(site!.id, e, now)));

  try {
    await deps.enqueue(rows);
  } catch {
    return json(503, { error: "queue_unavailable" }, { "retry-after": "5" });
  }
  return json(202, { accepted: rows.length });
}
