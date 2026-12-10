import { sanitizeUrl, serverEventId, serverEventVisitor, validateServerEventBatch, type IncomingServerEvent } from "@logbeam/shared";
import type { CollectorDeps, EventRow } from "./collect";
import { checkServerKey, json, readJson } from "./server-key";

/** The stored row for a checked server event. Device and country stay empty: they would describe the sender's server, not the visitor. */
export async function serverEventRow(siteId: string, e: IncomingServerEvent, now: Date): Promise<EventRow> {
  const page = e.url ? sanitizeUrl(e.url) : null;
  return {
    event_id: await serverEventId(siteId, e),
    site_id: siteId,
    ts: (e.occurred_at ? new Date(e.occurred_at) : now).toISOString(),
    type: "event",
    name: e.name,
    host: page?.host ?? "",
    path: page?.path ?? "",
    referrer: "",
    utm: {},
    country: "",
    region: "",
    city: "",
    device: "",
    browser: "",
    os: "",
    visitor_id: serverEventVisitor(e),
    session_id: "",
    user_id: e.user_id ?? "",
    props: e.props ?? {},
  };
}

/**
 * POST /v1/server-events
 * Custom events from a site's own backend: `Authorization: Bearer lb_rev_…` (the site's secret key) and
 * { events: [{ name, anonymous_id? | user_id?, event_id?, occurred_at?, url?, props? }] }, up to 100.
 * They count toward the plan like browser events, and pass the same per-site rate limit. Sending an
 * event again with the same event_id is a retry and is stored once.
 */
export async function handleServerEvents(request: Request, deps: CollectorDeps): Promise<Response> {
  const auth = await checkServerKey(request, deps, "server_events");
  if (!auth.ok) return auth.response;
  const site = auth.site;
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (deps.allowRequest && !(await deps.allowRequest(site.id, ip))) return json(429, { error: "rate_limited" }, { "retry-after": "10" });
  if (deps.allowCollection && !(await deps.allowCollection(site.id))) return json(402, { error: "plan_limit_reached" });

  const body = await readJson(request);
  if (!body.ok) return body.response;
  const now = (deps.now ?? (() => new Date()))();
  const batch = validateServerEventBatch(body.value, now);
  if (!batch.ok) return json(400, { error: "invalid_batch", detail: batch.error });

  const rows = await Promise.all(batch.value.events.map((e) => serverEventRow(site.id, e, now)));
  try {
    await deps.enqueue(rows);
  } catch {
    return json(503, { error: "queue_unavailable" }, { "retry-after": "5" });
  }
  return json(202, { accepted: rows.length });
}
