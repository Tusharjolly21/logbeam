import { createHmac, randomBytes } from "node:crypto";
import { sign } from "@logbeam/shared";
import { describe, expect, it } from "vitest";
import type { CollectorDeps, EventRow } from "../collect";
import { handleCollect } from "../collect";
import { VISITOR_METADATA_KEY } from "./common";
import { mapPolarEvent, verifyPolarSignature } from "./polar";

const SECRET = "whsec_" + randomBytes(24).toString("base64");
const HOOK = `lb_wh_${"P".repeat(22)}`;
const VISITOR = "0b6f3f7e-3c1a-4a4e-9a51-2a0f7d1c9e11";
const now = new Date("2026-12-05T12:00:00Z");
const nowSec = String(Math.floor(now.getTime() / 1000));

const order = {
  id: "ord_1",
  created_at: "2026-12-05T11:59:50Z",
  status: "paid",
  paid: true,
  total_amount: 2900,
  net_amount: 2500,
  currency: "usd",
  billing_reason: "subscription_cycle",
  customer_id: "cust_9",
  subscription_id: "sub_3",
  metadata: {},
  customer: { id: "cust_9", email: "buyer@example.com", name: "Buyer" },
  subscription: { id: "sub_3", metadata: { [VISITOR_METADATA_KEY]: VISITOR } },
};
const paid = { type: "order.paid", timestamp: "2026-12-05T11:59:58Z", api_version: "2026-10", data: order };
const refund = {
  type: "refund.updated",
  timestamp: "2026-12-05T11:59:59Z",
  data: { id: "rf_1", created_at: "2026-12-05T11:59:55Z", status: "succeeded", amount: 1000, currency: "usd", order_id: "ord_1", customer_id: "cust_9", metadata: {} },
};

describe("mapPolarEvent", () => {
  it("maps a paid order to a purchase, finding a renewal's visitor on its subscription", () => {
    expect(mapPolarEvent(paid)).toEqual({
      ok: true,
      event: {
        type: "purchase",
        order_id: "ord_1",
        amount_cents: 2900,
        currency: "USD",
        anonymous_id: VISITOR,
        user_id: "cust_9",
        occurred_at: "2026-12-05T11:59:50Z",
        props: { provider: "polar", subscription_id: "sub_3", billing_reason: "subscription_cycle" },
      },
    });
    expect(JSON.stringify(mapPolarEvent(paid))).not.toMatch(/buyer|Buyer/);
  });

  it("prefers the order's own metadata, as on a one-off purchase", () => {
    const oneOff = { ...order, billing_reason: "purchase", subscription_id: null, subscription: null, metadata: { [VISITOR_METADATA_KEY]: "anon-2" } };
    expect(mapPolarEvent({ ...paid, data: oneOff })).toMatchObject({ ok: true, event: { anonymous_id: "anon-2", props: { provider: "polar", billing_reason: "purchase" } } });
  });

  it("maps a succeeded refund to a refund of its order, and waits on pending ones", () => {
    for (const type of ["refund.created", "refund.updated"]) {
      expect(mapPolarEvent({ ...refund, type })).toMatchObject({ ok: true, event: { type: "refund", order_id: "ord_1", refund_id: "rf_1", amount_cents: 1000, currency: "USD", user_id: "cust_9" } });
    }
    expect(mapPolarEvent({ ...refund, data: { ...refund.data, status: "pending" } })).toEqual({ ok: false, ignored: "refund_not_succeeded" });
  });

  it("skips free orders, other event types and bodies that are not Polar events", () => {
    expect(mapPolarEvent({ ...paid, data: { ...order, total_amount: 0 } })).toEqual({ ok: false, ignored: "zero_amount" });
    expect(mapPolarEvent({ ...paid, type: "order.created" })).toEqual({ ok: false, ignored: "event_type" });
    expect(mapPolarEvent({ type: "order.paid" })).toEqual({ ok: false, ignored: "not_a_polar_event" });
  });
});

describe("verifyPolarSignature", () => {
  const body = JSON.stringify(paid);
  const headers = (sig: string, ts = nowSec) => new Headers({ "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` });

  it("accepts standard secrets (base64 part as the key)", async () => {
    const sig = await sign(SECRET, "msg_1", nowSec, body);
    expect(await verifyPolarSignature(SECRET, headers(sig!), body, now)).toMatchObject({ ok: true });
  });

  it("accepts older secrets, keyed with the UTF-8 bytes of the whole secret", async () => {
    const legacy = "whsec_" + randomBytes(16).toString("hex");
    const sig = createHmac("sha256", Buffer.from(legacy, "utf8")).update(`msg_1.${nowSec}.${body}`).digest("base64");
    expect(await verifyPolarSignature(legacy, headers(sig), body, now)).toMatchObject({ ok: true });
  });

  it("refuses forged and stale deliveries", async () => {
    const other = await sign("whsec_" + randomBytes(24).toString("base64"), "msg_1", nowSec, body);
    expect(await verifyPolarSignature(SECRET, headers(other!), body, now)).toEqual({ ok: false, reason: "mismatch" });
    const old = String(Number(nowSec) - 3600);
    expect(await verifyPolarSignature(SECRET, headers((await sign(SECRET, "msg_1", old, body))!, old), body, now)).toEqual({ ok: false, reason: "too_old" });
  });
});

describe("POST /v1/webhooks/polar/<id>", () => {
  it("stores a signed paid order and its refund, each once", async () => {
    const queued: EventRow[] = [];
    const deps: CollectorDeps = {
      getSite: async () => null,
      getRevenueWebhook: async (id) => (id === HOOK ? { site: { id: "s1", mode: "product" }, provider: "polar", signingSecret: SECRET } : null),
      enqueue: async (rows) => {
        queued.push(...rows);
      },
      hashSecret: "secret",
      now: () => now,
    };
    const deliver = async (body: unknown, id = "msg_1") => {
      const text = JSON.stringify(body);
      const sig = await sign(SECRET, id, nowSec, text);
      return handleCollect(
        new Request(`https://collect.logbeam.io/v1/webhooks/polar/${HOOK}`, {
          method: "POST",
          headers: { "webhook-id": id, "webhook-timestamp": nowSec, "webhook-signature": `v1,${sig}` },
          body: text,
        }),
        deps,
      );
    };
    expect((await deliver(paid)).status).toBe(202);
    expect(queued[0]).toMatchObject({ site_id: "s1", type: "purchase", visitor_id: VISITOR, user_id: "cust_9", props: { provider: "polar", order_id: "ord_1", amount_cents: 2900, currency: "USD" } });
    await deliver(paid, "msg_2");
    expect(queued[1]!.event_id).toBe(queued[0]!.event_id);
    await deliver({ ...refund, type: "refund.created" });
    await deliver(refund);
    expect(queued[2]).toMatchObject({ type: "refund", props: { order_id: "ord_1", amount_cents: 1000 } });
    expect(queued[3]!.event_id).toBe(queued[2]!.event_id);
  });
});
