import { isObj, payerProps, str, visitorFromMetadata, VISITOR_METADATA_KEY, type Obj, type ProviderEvent } from "./common";

/**
 * Turns a Dodo Payments webhook (already signature-checked) into a LogBeam revenue event.
 * `payment.succeeded` is a purchase and `refund.succeeded` a refund of that payment; every other
 * event type is ignored. Amounts are already in the currency's smallest unit, as LogBeam stores them.
 *
 * The site ties a payment to its visitor by putting the browser's id, from `logbeam("visitorId")`,
 * in the checkout's metadata under `logbeam_visitor_id`. Dodo copies checkout metadata onto the payment.
 * The customer's name and email from Dodo are kept as payer_name and payer_email, so Revenue shows who paid.
 */
export const DODO_VISITOR_METADATA_KEY = VISITOR_METADATA_KEY;

const customerOf = (data: Obj): string | undefined => (isObj(data.customer) ? str(data.customer.customer_id) : undefined);

/** The name and email the buyer gave at checkout. */
const payerOf = (data: Obj) => (isObj(data.customer) ? payerProps(data.customer.name, data.customer.email) : {});

export function mapDodoEvent(body: unknown): ProviderEvent {
  if (!isObj(body) || !isObj(body.data)) return { ok: false, ignored: "not_a_dodo_event" };
  const data = body.data;
  switch (body.type) {
    case "payment.succeeded": {
      // A zero charge made only to change a card is not a sale.
      if (data.is_update_payment_method === true) return { ok: false, ignored: "payment_method_update" };
      const subscription = str(data.subscription_id);
      return {
        ok: true,
        event: {
          type: "purchase",
          order_id: data.payment_id,
          amount_cents: data.total_amount,
          currency: data.currency,
          anonymous_id: visitorFromMetadata(data.metadata),
          user_id: customerOf(data),
          occurred_at: data.created_at,
          props: { provider: "dodo", ...(subscription ? { subscription_id: subscription } : {}), ...payerOf(data) },
        },
      };
    }
    case "refund.succeeded": {
      if (typeof data.amount !== "number" || !str(data.currency)) return { ok: false, ignored: "refund_without_amount" };
      return {
        ok: true,
        event: {
          type: "refund",
          order_id: data.payment_id,
          refund_id: data.refund_id,
          amount_cents: data.amount,
          currency: data.currency,
          anonymous_id: visitorFromMetadata(data.metadata),
          user_id: customerOf(data),
          occurred_at: data.created_at,
          props: { provider: "dodo", ...payerOf(data) },
        },
      };
    }
    default:
      return { ok: false, ignored: "event_type" };
  }
}
