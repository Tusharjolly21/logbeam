import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { CollectorDeps, EventRow } from "../collect";
import { handleCollect } from "../collect";
import { VISITOR_METADATA_KEY } from "./common";
import { mapStripeEvent } from "./stripe";
import { signStripe, verifyStripeSignature } from "./stripe-signature";

const SECRET = "whsec_" + randomBytes(24).toString("hex");
const HOOK = `lb_wh_${"S".repeat(22)}`;
const VISITOR = "0b6f3f7e-3c1a-4a4e-9a51-2a0f7d1c9e11";
const now = new Date("2026-12-05T12:00:00Z");
const nowSec = Math.floor(now.getTime() / 1000);

const event = (type: string, object: Record<string, unknown>) => ({
  id: "evt_1",
  object: "event",
  api_version: "2026-11-18.endive",
  created: nowSec - 5,
  livemode: false,
  type,
  data: { object },
});

const session = {
  id: "cs_test_1",
  object: "checkout.session",
  mode: "payment",
  payment_status: "paid",
  status: "complete",
  amount_total: 4900,
  currency: "usd",
  created: nowSec - 120,
  customer: "cus_9",
  customer_details: { email: "buyer@example.com", name: "Buyer" },
  client_reference_id: null,
  metadata: { [VISITOR_METADATA_KEY]: VISITOR, plan: "pro" },
  payment_intent: "pi_1",
  invoice: null,
  subscription: null,
};

const invoice = {
  id: "in_1",
  object: "invoice",
  amount_paid: 1900,
  currency: "eur",
  customer: "cus_9",
  customer_email: "buyer@example.com",
  billing_reason: "subscription_cycle",
  metadata: {},
  status: "paid",
  status_transitions: { paid_at: nowSec - 30 },
  parent: { type: "subscription_details", subscription_details: { subscription: "sub_3", metadata: { [VISITOR_METADATA_KEY]: VISITOR } } },
};

const refund = {
  id: "re_1",
  object: "refund",
  amount: 1000,
  currency: "usd",
  charge: "ch_1",
  payment_intent: "pi_1",
  customer: "cus_9",
  created: nowSec - 10,
  metadata: {},
  status: "succeeded",
};

describe("mapStripeEvent", () => {
  it("maps a paid Checkout Session to a purchase keyed by its payment intent", () => {
    expect(mapStripeEvent(event("checkout.session.completed", session))).toEqual({
      ok: true,
      event: {
        type: "purchase",
        order_id: "pi_1",
        amount_cents: 4900,
        currency: "USD",
        anonymous_id: VISITOR,
        user_id: "cus_9",
        occurred_at: new Date((nowSec - 5) * 1000).toISOString(),
        props: { provider: "stripe", payer_name: "Buyer", payer_email: "buyer@example.com" },
      },
    });
  });

  it("counts a bank debit once it settles, under the same order id", () => {
    const pending = { ...session, payment_status: "unpaid" };
    expect(mapStripeEvent(event("checkout.session.completed", pending))).toEqual({ ok: false, ignored: "not_paid_yet" });
    expect(mapStripeEvent(event("checkout.session.async_payment_succeeded", session))).toMatchObject({ ok: true, event: { order_id: "pi_1" } });
  });

  it("takes the visitor from a Payment Link's client_reference_id, but only when it is a LogBeam id", () => {
    const viaLink = { ...session, metadata: {}, client_reference_id: VISITOR };
    expect(mapStripeEvent(event("checkout.session.completed", viaLink))).toMatchObject({ ok: true, event: { anonymous_id: VISITOR } });
    const ownId = { ...session, metadata: {}, client_reference_id: "user_42" };
    expect(mapStripeEvent(event("checkout.session.completed", ownId))).toMatchObject({ ok: true, event: { anonymous_id: undefined } });
  });

  it("reads expanded ids", () => {
    const expanded = { ...session, payment_intent: { id: "pi_2" }, customer: { id: "cus_8", email: "buyer@example.com" } };
    expect(mapStripeEvent(event("checkout.session.completed", expanded))).toMatchObject({ ok: true, event: { order_id: "pi_2", user_id: "cus_8" } });
  });

  it("keeps who paid: the session's customer details, else its customer email", () => {
    const emailOnly = { ...session, customer_details: null, customer_email: "  only@example.com " };
    expect(mapStripeEvent(event("checkout.session.completed", emailOnly))).toMatchObject({ ok: true, event: { props: { provider: "stripe", payer_email: "only@example.com" } } });
    const nobody = { ...session, customer_details: { name: " ", email: "not-an-email" } };
    expect(mapStripeEvent(event("checkout.session.completed", nobody))).toMatchObject({ ok: true, event: { props: { provider: "stripe" } } });
    expect(JSON.stringify(mapStripeEvent(event("checkout.session.completed", nobody)))).not.toMatch(/payer|not-an-email/);
  });

  it("leaves subscriptions to their invoices, and skips setup-only sessions", () => {
    expect(mapStripeEvent(event("checkout.session.completed", { ...session, mode: "subscription", invoice: "in_1" }))).toEqual({ ok: false, ignored: "subscription_checkout" });
    expect(mapStripeEvent(event("checkout.session.completed", { ...session, mode: "setup" }))).toEqual({ ok: false, ignored: "no_payment" });
    expect(mapStripeEvent(event("checkout.session.completed", { ...session, payment_status: "no_payment_required" }))).toEqual({ ok: false, ignored: "no_payment" });
  });

  it("maps a paid subscription invoice to a purchase with the visitor from the subscription's metadata", () => {
    expect(mapStripeEvent(event("invoice.paid", invoice))).toEqual({
      ok: true,
      event: {
        type: "purchase",
        order_id: "in_1",
        amount_cents: 1900,
        currency: "EUR",
        anonymous_id: VISITOR,
        user_id: "cus_9",
        occurred_at: new Date((nowSec - 30) * 1000).toISOString(),
        props: { provider: "stripe", subscription_id: "sub_3", billing_reason: "subscription_cycle", payer_email: "buyer@example.com" },
      },
    });
  });

  it("reads invoices from API versions before parent existed", () => {
    const legacy = { ...invoice, parent: undefined, subscription: "sub_4", subscription_details: { metadata: { [VISITOR_METADATA_KEY]: VISITOR } } };
    expect(mapStripeEvent(event("invoice.paid", legacy))).toMatchObject({ ok: true, event: { anonymous_id: VISITOR, props: { subscription_id: "sub_4" } } });
  });

  it("skips one-off and free invoices", () => {
    expect(mapStripeEvent(event("invoice.paid", { ...invoice, parent: null }))).toEqual({ ok: false, ignored: "not_a_subscription_invoice" });
    expect(mapStripeEvent(event("invoice.paid", { ...invoice, amount_paid: 0 }))).toEqual({ ok: false, ignored: "zero_amount" });
  });

  it("maps a succeeded refund to a refund of the payment, and waits on pending ones", () => {
    for (const type of ["refund.created", "refund.updated", "charge.refund.updated"]) {
      expect(mapStripeEvent(event(type, refund))).toMatchObject({ ok: true, event: { type: "refund", order_id: "pi_1", refund_id: "re_1", amount_cents: 1000, currency: "USD", user_id: "cus_9" } });
    }
    expect(mapStripeEvent(event("refund.created", { ...refund, status: "pending" }))).toEqual({ ok: false, ignored: "refund_not_succeeded" });
    expect(mapStripeEvent(event("refund.created", { ...refund, payment_intent: null }))).toMatchObject({ ok: true, event: { order_id: "ch_1" } });
    expect(mapStripeEvent(event("refund.created", { ...refund, payment_intent: null, charge: null }))).toEqual({ ok: false, ignored: "refund_without_payment" });
  });

  it("ignores other event types and bodies that are not Stripe events", () => {
    expect(mapStripeEvent(event("customer.created", {}))).toEqual({ ok: false, ignored: "event_type" });
    expect(mapStripeEvent({ type: "invoice.paid" })).toEqual({ ok: false, ignored: "not_a_stripe_event" });
    expect(mapStripeEvent("nope")).toEqual({ ok: false, ignored: "not_a_stripe_event" });
  });
});

describe("verifyStripeSignature", () => {
  const body = JSON.stringify(event("invoice.paid", invoice));
  const headers = (value: string) => new Headers({ "stripe-signature": value });

  it("matches Stripe's documented scheme: hex HMAC-SHA256 of '<t>.<body>' keyed with the whole secret", async () => {
    const expected = createHmac("sha256", SECRET).update(`${nowSec}.${body}`).digest("hex");
    expect(await signStripe(SECRET, String(nowSec), body)).toBe(expected);
    expect(await verifyStripeSignature(SECRET, headers(`t=${nowSec},v1=${expected},v0=ignored`), body, now)).toEqual({ ok: true });
  });

  it("accepts any v1 entry, as during a secret roll", async () => {
    const sig = await signStripe(SECRET, String(nowSec), body);
    expect(await verifyStripeSignature(SECRET, headers(`t=${nowSec},v1=${"0".repeat(64)},v1=${sig}`), body, now)).toEqual({ ok: true });
  });

  it("refuses missing, stale, malformed and forged signatures", async () => {
    const sig = await signStripe(SECRET, String(nowSec), body);
    expect(await verifyStripeSignature(SECRET, new Headers(), body, now)).toEqual({ ok: false, reason: "missing_headers" });
    expect(await verifyStripeSignature(SECRET, headers(`t=${nowSec}`), body, now)).toEqual({ ok: false, reason: "missing_headers" });
    expect(await verifyStripeSignature(SECRET, headers(`t=soon,v1=${sig}`), body, now)).toEqual({ ok: false, reason: "bad_timestamp" });
    const old = String(nowSec - 3600);
    expect(await verifyStripeSignature(SECRET, headers(`t=${old},v1=${await signStripe(SECRET, old, body)}`), body, now)).toEqual({ ok: false, reason: "too_old" });
    expect(await verifyStripeSignature(SECRET, headers(`t=${nowSec},v1=${sig}`), body + " ", now)).toEqual({ ok: false, reason: "mismatch" });
    expect(await verifyStripeSignature("whsec_other", headers(`t=${nowSec},v1=${sig}`), body, now)).toEqual({ ok: false, reason: "mismatch" });
  });
});

describe("POST /v1/webhooks/stripe/<id>", () => {
  function setup(provider = "stripe") {
    const queued: EventRow[] = [];
    const deps: CollectorDeps = {
      getSite: async () => null,
      getRevenueWebhook: async (id) => (id === HOOK ? { site: { id: "s1", mode: "product" }, provider, signingSecret: SECRET } : null),
      enqueue: async (rows) => {
        queued.push(...rows);
      },
      hashSecret: "secret",
      now: () => now,
    };
    return { deps, queued };
  }

  async function delivery(body: unknown, secret = SECRET) {
    const text = JSON.stringify(body);
    const sig = await signStripe(secret, String(nowSec), text);
    return new Request(`https://collect.logbeam.io/v1/webhooks/stripe/${HOOK}`, {
      method: "POST",
      headers: { "content-type": "application/json", "stripe-signature": `t=${nowSec},v1=${sig}` },
      body: text,
    });
  }

  it("stores a signed sale, its settled twin once, and its refund", async () => {
    const { deps, queued } = setup();
    expect((await handleCollect(await delivery(event("checkout.session.completed", session)), deps)).status).toBe(202);
    expect(queued[0]).toMatchObject({ site_id: "s1", type: "purchase", visitor_id: VISITOR, user_id: "cus_9", props: { provider: "stripe", amount_cents: 4900, currency: "USD", order_id: "pi_1" } });
    await handleCollect(await delivery(event("checkout.session.async_payment_succeeded", session)), deps);
    expect(queued[1]!.event_id).toBe(queued[0]!.event_id);
    await handleCollect(await delivery(event("refund.created", refund)), deps);
    await handleCollect(await delivery(event("refund.updated", refund)), deps);
    expect(queued[2]).toMatchObject({ type: "refund", props: { order_id: "pi_1", amount_cents: 1000 } });
    expect(queued[3]!.event_id).toBe(queued[2]!.event_id);
  });

  it("refuses a delivery signed with another secret, or a Standard Webhooks one", async () => {
    const { deps, queued } = setup();
    expect((await handleCollect(await delivery(event("invoice.paid", invoice), "whsec_" + randomBytes(24).toString("hex")), deps)).status).toBe(401);
    const dodoStyle = new Request(`https://collect.logbeam.io/v1/webhooks/stripe/${HOOK}`, {
      method: "POST",
      headers: { "webhook-id": "msg_1", "webhook-timestamp": String(nowSec), "webhook-signature": "v1,abc" },
      body: "{}",
    });
    expect((await handleCollect(dodoStyle, deps)).status).toBe(401);
    expect(queued).toHaveLength(0);
  });

  it("answers 200 for events it skips, and 404 when the id belongs to another provider", async () => {
    const { deps } = setup();
    const skipped = await handleCollect(await delivery(event("checkout.session.completed", { ...session, mode: "subscription" })), deps);
    expect(skipped.status).toBe(200);
    expect(await skipped.json()).toEqual({ ignored: "subscription_checkout" });
    expect((await handleCollect(await delivery(event("invoice.paid", invoice)), setup("dodo").deps)).status).toBe(404);
  });
});
