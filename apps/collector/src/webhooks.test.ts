import { randomBytes } from "node:crypto";
import { sign } from "@logbeam/shared";
import { describe, expect, it } from "vitest";
import type { CollectorDeps, EventRow } from "./collect";
import { handleCollect } from "./collect";
import { DODO_VISITOR_METADATA_KEY, mapDodoEvent } from "./providers/dodo";

const SECRET = "whsec_" + randomBytes(24).toString("base64");
const HOOK = `lb_wh_${"B".repeat(22)}`;
const now = new Date("2026-12-05T12:00:00Z");
const nowSec = String(Math.floor(now.getTime() / 1000));

const payment = {
  business_id: "bus_1",
  type: "payment.succeeded",
  timestamp: "2026-12-05T11:59:58Z",
  data: {
    payment_id: "pay_1",
    total_amount: 4900,
    currency: "USD",
    created_at: "2026-12-05T11:59:50Z",
    metadata: { [DODO_VISITOR_METADATA_KEY]: "anon-7", plan: "pro" },
    customer: { customer_id: "cus_9", email: "buyer@example.com", name: "Buyer" },
    subscription_id: "sub_3",
    is_update_payment_method: false,
  },
};
const refund = {
  business_id: "bus_1",
  type: "refund.succeeded",
  timestamp: "2026-12-05T11:59:59Z",
  data: { refund_id: "ref_1", payment_id: "pay_1", amount: 1000, currency: "USD", created_at: "2026-12-05T11:59:55Z", is_partial: true, metadata: {}, customer: { customer_id: "cus_9" } },
};

function setup(opts: { mode?: "private" | "product"; lookupFails?: boolean; enqueueFails?: boolean; provider?: string } = {}) {
  const queued: EventRow[] = [];
  const deps: CollectorDeps = {
    getSite: async () => null,
    getRevenueWebhook: async (id) => {
      if (opts.lookupFails) throw new Error("db down");
      return id === HOOK ? { site: { id: "s1", mode: opts.mode ?? "product" }, provider: opts.provider ?? "dodo", signingSecret: SECRET } : null;
    },
    enqueue: async (rows) => {
      if (opts.enqueueFails) throw new Error("queue down");
      queued.push(...rows);
    },
    hashSecret: "secret",
    now: () => now,
  };
  return { deps, queued };
}

async function delivery(body: unknown, { secret = SECRET, id = "msg_1", ts = nowSec, path = `/v1/webhooks/dodo/${HOOK}`, method = "POST" } = {}) {
  const text = JSON.stringify(body);
  const sig = await sign(secret, id, ts, text);
  return new Request(`https://collect.logbeam.io${path}`, {
    method,
    headers: { "content-type": "application/json", "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` },
    body: method === "POST" ? text : undefined,
  });
}

describe("mapDodoEvent", () => {
  it("maps a successful payment to a purchase with the visitor from checkout metadata", () => {
    expect(mapDodoEvent(payment)).toEqual({
      ok: true,
      event: {
        type: "purchase",
        order_id: "pay_1",
        amount_cents: 4900,
        currency: "USD",
        anonymous_id: "anon-7",
        user_id: "cus_9",
        occurred_at: "2026-12-05T11:59:50Z",
        props: { provider: "dodo", subscription_id: "sub_3", payer_name: "Buyer", payer_email: "buyer@example.com" },
      },
    });
  });

  it("keeps what a payment in another currency is worth in the settlement currency", () => {
    const rupees = { ...payment, data: { ...payment.data, total_amount: 349900, currency: "INR", settlement_amount: 3788, settlement_currency: "USD" } };
    expect(mapDodoEvent(rupees)).toMatchObject({ ok: true, event: { amount_cents: 349900, currency: "INR", props: { base_amount_cents: 3788, base_currency: "USD" } } });
    // Paid in the settlement currency already: the amount charged stays the one that counts.
    const dollars = { ...payment, data: { ...payment.data, settlement_amount: 4700, settlement_currency: "USD" } };
    expect(JSON.stringify(mapDodoEvent(dollars))).not.toMatch(/base_/);
    for (const bad of [{ settlement_amount: 37.88, settlement_currency: "USD" }, { settlement_amount: 3788, settlement_currency: "" }, { settlement_amount: -1, settlement_currency: "USD" }]) {
      expect(JSON.stringify(mapDodoEvent({ ...rupees, data: { ...rupees.data, ...bad } }))).not.toMatch(/base_/);
    }
  });

  it("keeps who paid, cutting a very long name", () => {
    const long = { ...payment, data: { ...payment.data, customer: { customer_id: "cus_9", name: "N".repeat(500), email: "buyer@example.com" } } };
    const mapped = mapDodoEvent(long);
    expect(mapped.ok && (mapped.event.props as Record<string, string>).payer_name).toBe("N".repeat(200));
    expect(mapDodoEvent(refund)).toMatchObject({ ok: true, event: { props: { provider: "dodo" } } });
    expect(JSON.stringify(mapDodoEvent(refund))).not.toMatch(/payer/);
  });

  it("maps a successful refund to a refund of the same order", () => {
    expect(mapDodoEvent(refund)).toMatchObject({ ok: true, event: { type: "refund", order_id: "pay_1", refund_id: "ref_1", amount_cents: 1000, anonymous_id: undefined, user_id: "cus_9" } });
  });

  it("ignores other event types, card updates and refunds without an amount", () => {
    expect(mapDodoEvent({ ...payment, type: "subscription.renewed" })).toEqual({ ok: false, ignored: "event_type" });
    expect(mapDodoEvent({ ...payment, data: { ...payment.data, is_update_payment_method: true } })).toEqual({ ok: false, ignored: "payment_method_update" });
    expect(mapDodoEvent({ ...refund, data: { ...refund.data, amount: null } })).toEqual({ ok: false, ignored: "refund_without_amount" });
    expect(mapDodoEvent("nope")).toEqual({ ok: false, ignored: "not_a_dodo_event" });
  });
});

describe("POST /v1/webhooks/dodo/<id>", () => {
  it("stores a signed payment like POST /v1/revenue, once per payment", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(await delivery(payment), deps);
    expect(res.status).toBe(202);
    expect(queued[0]).toMatchObject({
      site_id: "s1",
      type: "purchase",
      visitor_id: "anon-7",
      user_id: "cus_9",
      ts: "2026-12-05T11:59:50.000Z",
      props: { provider: "dodo", subscription_id: "sub_3", payer_name: "Buyer", payer_email: "buyer@example.com", amount_cents: 4900, currency: "USD", order_id: "pay_1" },
    });
    await handleCollect(await delivery(payment, { id: "msg_2" }), deps);
    expect(queued[1]!.event_id).toBe(queued[0]!.event_id);
    await handleCollect(await delivery(refund), deps);
    expect(queued[2]).toMatchObject({ type: "refund", props: { order_id: "pay_1", amount_cents: 1000 } });
    expect(queued[2]!.event_id).not.toBe(queued[0]!.event_id);
  });

  it("rejects a bad or stale signature and stores nothing", async () => {
    const { deps, queued } = setup();
    const forged = await handleCollect(await delivery(payment, { secret: "whsec_" + randomBytes(24).toString("base64") }), deps);
    expect(forged.status).toBe(401);
    const stale = await handleCollect(await delivery(payment, { ts: String(Number(nowSec) - 3600) }), deps);
    expect(stale.status).toBe(401);
    expect(await stale.json()).toMatchObject({ detail: "too_old" });
    const tampered = await delivery(payment);
    const changed = new Request(tampered.url, { method: "POST", headers: tampered.headers, body: JSON.stringify({ ...payment, data: { ...payment.data, total_amount: 1 } }) });
    expect((await handleCollect(changed, deps)).status).toBe(401);
    expect(queued).toHaveLength(0);
  });

  it("answers 2xx for events it does not use, so the provider stops resending them", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(await delivery({ ...payment, type: "payout.success" }), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ignored: "event_type" });
    const old = await handleCollect(await delivery({ ...payment, data: { ...payment.data, created_at: "2026-01-01T00:00:00Z" } }), deps);
    expect(old.status).toBe(200);
    expect(await old.json()).toMatchObject({ ignored: "invalid_event" });
    expect(queued).toHaveLength(0);
  });

  it("answers 404 for an unknown id or provider, 405 for other methods, 409 outside Product mode, 503 when it cannot store", async () => {
    expect((await handleCollect(await delivery(payment, { path: `/v1/webhooks/dodo/lb_wh_${"C".repeat(22)}` }), setup().deps)).status).toBe(404);
    expect((await handleCollect(await delivery(payment, { path: `/v1/webhooks/stripe/${HOOK}` }), setup().deps)).status).toBe(404);
    expect((await handleCollect(await delivery(payment), setup({ provider: "polar" }).deps)).status).toBe(404);
    expect((await handleCollect(await delivery(payment, { method: "GET" }), setup().deps)).status).toBe(405);
    expect((await handleCollect(await delivery(payment), setup({ mode: "private" }).deps)).status).toBe(409);
    expect((await handleCollect(await delivery(payment), setup({ lookupFails: true }).deps)).status).toBe(503);
    expect((await handleCollect(await delivery(payment), setup({ enqueueFails: true }).deps)).status).toBe(503);
    const off: CollectorDeps = { ...setup().deps, getRevenueWebhook: undefined };
    expect((await handleCollect(await delivery(payment), off)).status).toBe(404);
  });
});
