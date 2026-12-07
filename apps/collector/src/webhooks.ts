import { validateRevenueEvent, verifyWebhookSignature } from "@logbeam/shared";
import type { CollectorDeps } from "./collect";
import type { WebhookProvider } from "./providers/common";
import { mapDodoEvent } from "./providers/dodo";
import { mapPolarEvent, verifyPolarSignature } from "./providers/polar";
import { mapStripeEvent } from "./providers/stripe";
import { verifyStripeSignature } from "./providers/stripe-signature";
import { revenueRow } from "./revenue";

const MAX_BODY_BYTES = 256 * 1024;
const PATH_RE = /^\/v1\/webhooks\/([a-z]+)\/([^/]+)$/;

/** How each provider signs and shapes its deliveries. */
const PROVIDERS: Record<string, WebhookProvider> = {
  dodo: { verify: verifyWebhookSignature, map: mapDodoEvent },
  stripe: { verify: verifyStripeSignature, map: mapStripeEvent },
  polar: { verify: verifyPolarSignature, map: mapPolarEvent },
};

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });
}

export const isWebhookPath = (pathname: string): boolean => PATH_RE.test(pathname);

/**
 * POST /v1/webhooks/<provider>/<webhook id>
 * A payment provider posts its events here. The id names the site's connection (set up in site
 * settings); the delivery must carry a valid signature made with the provider's signing secret
 * (Standard Webhooks for Dodo and Polar, Stripe-Signature for Stripe), which also stops replays older than 5 minutes. Purchases and refunds are stored
 * like POST /v1/revenue, with the same event ids, so a redelivery is counted once.
 *
 * Status codes follow what the provider does with them: 2xx for anything it should not resend,
 * including event types LogBeam does not use; 401 for a bad signature; 503 to have it retry later.
 */
export async function handleWebhook(request: Request, deps: CollectorDeps): Promise<Response> {
  const match = PATH_RE.exec(new URL(request.url).pathname);
  const [, provider, webhookId] = match ?? [];
  const handler = provider && Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : undefined;
  if (!deps.getRevenueWebhook || !handler || !webhookId) return json(404, { error: "not_found" });
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" }, { allow: "POST" });

  let target: Awaited<ReturnType<NonNullable<CollectorDeps["getRevenueWebhook"]>>> = null;
  try {
    target = await deps.getRevenueWebhook(webhookId);
  } catch {
    return json(503, { error: "lookup_unavailable" }, { "retry-after": "5" });
  }
  if (!target || target.provider !== provider) return json(404, { error: "unknown_webhook" });

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json(413, { error: "payload_too_large" });
  const now = (deps.now ?? (() => new Date()))();
  const signature = await handler.verify(target.signingSecret, request.headers, text, now);
  if (!signature.ok) return json(401, { error: "invalid_signature", detail: signature.reason });
  // Checked only once the delivery is proven to come from the provider, so this answer reveals nothing to others.
  if (target.site.mode !== "product") return json(409, { error: "revenue_needs_product_mode" });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { error: "invalid_json" });
  }
  const mapped = handler.map(body);
  if (!mapped.ok) return json(200, { ignored: mapped.ignored });
  const event = validateRevenueEvent(mapped.event, now);
  // Resending will not fix a payment LogBeam cannot store (say, one older than the backfill window).
  if (!event.ok) return json(200, { ignored: "invalid_event", detail: event.error });

  try {
    await deps.enqueue([await revenueRow(target.site.id, event.value, now)]);
  } catch {
    return json(503, { error: "queue_unavailable" }, { "retry-after": "5" });
  }
  return json(202, { accepted: 1 });
}
