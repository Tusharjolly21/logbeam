import { isObj, payerProps, str, visitorFromMetadata, type Obj, type ProviderEvent } from "./common";

/**
 * Turns a Stripe webhook (already signature-checked) into a LogBeam revenue event.
 *
 * - One-off sales come from Checkout: `checkout.session.completed` once it is paid, or
 *   `checkout.session.async_payment_succeeded` for bank debits that settle later. The order id is
 *   the payment intent, so the two events for one sale count once.
 * - Subscription payments, the first one and every renewal, come from `invoice.paid`. Checkout in
 *   subscription mode is skipped, because its first invoice is counted here. The order id is the invoice.
 * - Refunds come from `refund.created` and `refund.updated` (and `charge.refund.updated` on API
 *   versions before 2024-10-28) once the refund has succeeded; the refund id keeps it counted once.
 *
 * The visitor comes from `logbeam_visitor_id` in metadata: the Checkout Session's for one-off sales,
 * the subscription's (`subscription_data.metadata` at checkout) or the invoice's for subscriptions.
 * A Payment Link can pass it as `client_reference_id` instead, so that is used when it is a LogBeam id.
 *
 * Stripe sends payloads in the endpoint's API version, so this reads only fields that are stable
 * across versions, with a fallback where Stripe moved one (an invoice's subscription details).
 * Amounts are already in the currency's smallest unit, as LogBeam stores them. The buyer's name and email
 * (a session's customer_details, an invoice's customer_name and customer_email) are kept as payer_name and
 * payer_email, so Revenue shows who paid.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id field, which Stripe sends as a string or, when expanded, as an object with an id. */
const idOf = (v: unknown): string | undefined => str(v) ?? (isObj(v) ? str(v.id) : undefined);

const isoFromUnix = (v: unknown): string | undefined =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? new Date(v * 1000).toISOString() : undefined;

const upper = (v: unknown): unknown => (typeof v === "string" ? v.toUpperCase() : v);

function checkoutPurchase(session: Obj, eventCreated: unknown): ProviderEvent {
  if (session.mode === "subscription") return { ok: false, ignored: "subscription_checkout" };
  if (session.mode !== "payment") return { ok: false, ignored: "no_payment" };
  if (session.payment_status === "no_payment_required") return { ok: false, ignored: "no_payment" };
  // An unpaid completed session is a bank debit still settling: async_payment_succeeded follows.
  if (session.payment_status !== "paid") return { ok: false, ignored: "not_paid_yet" };
  const reference = str(session.client_reference_id);
  const details = isObj(session.customer_details) ? session.customer_details : {};
  return {
    ok: true,
    event: {
      type: "purchase",
      order_id: idOf(session.payment_intent) ?? session.id,
      amount_cents: session.amount_total,
      currency: upper(session.currency),
      anonymous_id: visitorFromMetadata(session.metadata) ?? (reference && UUID_RE.test(reference) ? reference : undefined),
      user_id: idOf(session.customer),
      occurred_at: isoFromUnix(eventCreated) ?? isoFromUnix(session.created),
      props: { provider: "stripe", ...payerProps(details.name, details.email ?? session.customer_email) },
    },
  };
}

function invoicePurchase(invoice: Obj, eventCreated: unknown): ProviderEvent {
  // Newer API versions keep the subscription under parent.subscription_details; older ones on the invoice.
  const parent = isObj(invoice.parent) ? invoice.parent : {};
  const details = isObj(parent.subscription_details) ? parent.subscription_details : isObj(invoice.subscription_details) ? invoice.subscription_details : {};
  const subscription = idOf(details.subscription) ?? idOf(invoice.subscription);
  // One-off sales are counted from Checkout; counting their invoices too would count them twice.
  if (!subscription) return { ok: false, ignored: "not_a_subscription_invoice" };
  if (typeof invoice.amount_paid !== "number" || invoice.amount_paid <= 0) return { ok: false, ignored: "zero_amount" };
  const transitions = isObj(invoice.status_transitions) ? invoice.status_transitions : {};
  const reason = str(invoice.billing_reason);
  return {
    ok: true,
    event: {
      type: "purchase",
      order_id: invoice.id,
      amount_cents: invoice.amount_paid,
      currency: upper(invoice.currency),
      anonymous_id: visitorFromMetadata(details.metadata, invoice.metadata),
      user_id: idOf(invoice.customer),
      occurred_at: isoFromUnix(transitions.paid_at) ?? isoFromUnix(eventCreated),
      props: { provider: "stripe", subscription_id: subscription, ...(reason ? { billing_reason: reason } : {}), ...payerProps(invoice.customer_name, invoice.customer_email) },
    },
  };
}

function refundEvent(refund: Obj): ProviderEvent {
  // Card refunds can sit pending; refund.updated reports the outcome, and only money returned counts.
  if (refund.status !== "succeeded") return { ok: false, ignored: "refund_not_succeeded" };
  const order = idOf(refund.payment_intent) ?? idOf(refund.charge);
  if (!order) return { ok: false, ignored: "refund_without_payment" };
  return {
    ok: true,
    event: {
      type: "refund",
      order_id: order,
      refund_id: refund.id,
      amount_cents: refund.amount,
      currency: upper(refund.currency),
      anonymous_id: visitorFromMetadata(refund.metadata),
      user_id: idOf(refund.customer),
      occurred_at: isoFromUnix(refund.created),
      props: { provider: "stripe" },
    },
  };
}

export function mapStripeEvent(body: unknown): ProviderEvent {
  if (!isObj(body) || !isObj(body.data) || !isObj(body.data.object) || typeof body.type !== "string") {
    return { ok: false, ignored: "not_a_stripe_event" };
  }
  const object = body.data.object;
  switch (body.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      return checkoutPurchase(object, body.created);
    case "invoice.paid":
      return invoicePurchase(object, body.created);
    case "refund.created":
    case "refund.updated":
    case "charge.refund.updated":
      return refundEvent(object);
    default:
      return { ok: false, ignored: "event_type" };
  }
}
