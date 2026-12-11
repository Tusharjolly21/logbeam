import { standardWebhookKey, verifyWithKeys } from "@logbeam/shared";
import { isObj, payerProps, str, visitorFromMetadata, type ProviderEvent, type SignatureResult } from "./common";

/**
 * Turns a Polar webhook (already signature-checked) into a LogBeam revenue event.
 * `order.paid` is a purchase (one-off sales, the first subscription payment and every renewal) and
 * a succeeded `refund.created` / `refund.updated` a refund of its order; every other type is ignored.
 *
 * The visitor comes from `logbeam_visitor_id` in the checkout's metadata, which Polar copies onto
 * the order and the subscription, so renewals find it on the order's subscription.
 * Amounts are already in the currency's smallest unit, as LogBeam stores them. The order's customer name
 * and email are kept as payer_name and payer_email, so Revenue shows who paid.
 */
export function mapPolarEvent(body: unknown): ProviderEvent {
  if (!isObj(body) || !isObj(body.data) || typeof body.type !== "string") return { ok: false, ignored: "not_a_polar_event" };
  const data = body.data;
  const upper = (v: unknown): unknown => (typeof v === "string" ? v.toUpperCase() : v);
  switch (body.type) {
    case "order.paid": {
      // Free orders (a 100% discount, a trial start) are not sales.
      if (typeof data.total_amount !== "number" || data.total_amount <= 0) return { ok: false, ignored: "zero_amount" };
      const subscription = str(data.subscription_id);
      const reason = str(data.billing_reason);
      const customer = isObj(data.customer) ? data.customer : {};
      return {
        ok: true,
        event: {
          type: "purchase",
          order_id: data.id,
          amount_cents: data.total_amount,
          currency: upper(data.currency),
          anonymous_id: visitorFromMetadata(data.metadata, isObj(data.subscription) ? data.subscription.metadata : undefined),
          user_id: str(data.customer_id),
          occurred_at: data.created_at,
          props: { provider: "polar", ...(subscription ? { subscription_id: subscription } : {}), ...(reason ? { billing_reason: reason } : {}), ...payerProps(customer.name, customer.email) },
        },
      };
    }
    case "refund.created":
    case "refund.updated": {
      // A refund can start pending; refund.updated reports the outcome, and only money returned counts.
      if (data.status !== "succeeded") return { ok: false, ignored: "refund_not_succeeded" };
      return {
        ok: true,
        event: {
          type: "refund",
          order_id: data.order_id,
          refund_id: data.id,
          amount_cents: data.amount,
          currency: upper(data.currency),
          anonymous_id: visitorFromMetadata(data.metadata),
          user_id: str(data.customer_id),
          occurred_at: data.created_at,
          props: { provider: "polar" },
        },
      };
    }
    default:
      return { ok: false, ignored: "event_type" };
  }
}

/**
 * Polar signs with Standard Webhooks. Secrets made since September 2026 are standard (the base64 part
 * of "whsec_…" is the key); older ones use the UTF-8 bytes of the whole secret. Both are tried, as
 * Polar's own SDK does, so either kind of endpoint works.
 */
export function verifyPolarSignature(secret: string, headers: Headers, rawBody: string, now: Date): Promise<SignatureResult> {
  const keys = [new TextEncoder().encode(secret) as Uint8Array<ArrayBuffer>];
  const standard = standardWebhookKey(secret);
  if (standard && standard.length > 0) keys.push(standard);
  return verifyWithKeys(keys, headers, rawBody, now);
}
