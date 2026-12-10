import { revenueEventId, revenueProps, validateRevenueBatch, type IncomingRevenueEvent } from "@logbeam/shared";
import type { CollectorDeps, EventRow } from "./collect";
import { checkServerKey, json, readJson } from "./server-key";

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
    region: "",
    city: "",
    device: "",
    browser: "",
    os: "",
    visitor_id: e.anonymous_id ?? "",
    session_id: "",
    user_id: e.user_id ?? "",
    props: revenueProps(e),
  };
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
  const auth = await checkServerKey(request, deps, "revenue");
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body.ok) return body.response;
  const now = (deps.now ?? (() => new Date()))();
  const batch = validateRevenueBatch(body.value, now);
  if (!batch.ok) return json(400, { error: "invalid_batch", detail: batch.error });

  const rows = await Promise.all(batch.value.events.map((e) => revenueRow(auth.site.id, e, now)));
  try {
    await deps.enqueue(rows);
  } catch {
    return json(503, { error: "queue_unavailable" }, { "retry-after": "5" });
  }
  return json(202, { accepted: rows.length });
}
