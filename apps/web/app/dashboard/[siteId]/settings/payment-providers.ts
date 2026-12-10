import type { RevenueProvider } from "@logbeam/sites";

/** What the settings page tells a site owner about each payment provider it can connect. */
export interface ProviderGuide {
  name: string;
  /** What LogBeam reads from it, in a few words, under its name while it is not connected. */
  blurb: string;
  /** Event types to send to LogBeam's endpoint, as the provider names them. */
  events: string[];
  /** Where the signing secret is shown, finishing "Copy the endpoint's signing secret from …". */
  secretFrom: string;
  /** How the visitor id gets onto the payment. */
  visitorNote: string;
  checkout: string;
}

const browser = `// In the browser: send this with the "Buy" request to your server.
const visitorId = logbeam("visitorId");
`;

export const PROVIDER_GUIDES: Record<RevenueProvider, ProviderGuide> = {
  dodo: {
    name: "Dodo Payments",
    blurb: "Payments, subscriptions and refunds",
    events: ["payment.succeeded", "refund.succeeded"],
    secretFrom: "Dodo",
    visitorNote:
      "When your server creates the Dodo checkout, put the visitor id from the browser in its metadata. Dodo copies it onto the payment, and LogBeam reads it from there. Payments without it still count, without their visits.",
    checkout: `${browser}
// On your server, when creating the checkout session:
await dodo.checkoutSessions.create({
  product_cart: [{ product_id: "pdt_…", quantity: 1 }],
  metadata: { logbeam_visitor_id: visitorId },
});`,
  },
  stripe: {
    name: "Stripe",
    blurb: "Checkout, Payment Links, subscriptions and refunds",
    events: ["checkout.session.completed", "checkout.session.async_payment_succeeded", "invoice.paid", "refund.created", "refund.updated"],
    secretFrom: "Stripe (Developers, Webhooks, then the endpoint)",
    visitorNote:
      "One-off payments are counted from the Checkout Session and subscriptions from each paid invoice, so put the visitor id in the session's metadata, or on the subscription for subscriptions. With a Payment Link, add ?client_reference_id=<visitor id> to the link instead. Payments without it still count, without their visits.",
    checkout: `${browser}
// On your server, for a one-off payment:
await stripe.checkout.sessions.create({
  mode: "payment",
  line_items: [{ price: "price_…", quantity: 1 }],
  metadata: { logbeam_visitor_id: visitorId },
  success_url: "https://…",
});

// For a subscription, on the subscription, so every renewal carries it:
await stripe.checkout.sessions.create({
  mode: "subscription",
  line_items: [{ price: "price_…", quantity: 1 }],
  subscription_data: { metadata: { logbeam_visitor_id: visitorId } },
  success_url: "https://…",
});`,
  },
  polar: {
    name: "Polar",
    blurb: "Orders, subscriptions and refunds",
    events: ["order.paid", "refund.created", "refund.updated"],
    secretFrom: "Polar (Settings, then Webhooks)",
    visitorNote:
      "When your server creates the Polar checkout, put the visitor id from the browser in its metadata. Polar copies it onto the order and the subscription, so renewals keep it. Payments without it still count, without their visits.",
    checkout: `${browser}
// On your server, when creating the checkout:
await polar.checkouts.create({
  products: ["<product id>"],
  metadata: { logbeam_visitor_id: visitorId },
  successUrl: "https://…",
});`,
  },
};
