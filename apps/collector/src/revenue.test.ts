import { describe, expect, it } from "vitest";
import type { CollectorDeps, EventRow } from "./collect";
import { handleCollect } from "./collect";

const KEY = `lb_rev_${"A".repeat(43)}`;
const now = new Date("2026-12-05T12:00:00Z");

function setup(mode: "private" | "product" = "product", opts: { enqueueFails?: boolean; lookupFails?: boolean } = {}) {
  const queued: EventRow[] = [];
  const deps: CollectorDeps = {
    getSite: async () => null,
    getRevenueSite: async (k) => {
      if (opts.lookupFails) throw new Error("db down");
      return k === KEY ? { id: "s1", mode } : null;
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

const post = (body: unknown, headers: Record<string, string> = { authorization: `Bearer ${KEY}` }, method = "POST") =>
  new Request("https://collect.logbeam.io/v1/revenue", { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined });
const purchase = { type: "purchase", order_id: "ord_1", amount_cents: 1900, currency: "usd", anonymous_id: "anon-1", user_id: "u1" };

describe("POST /v1/revenue", () => {
  it("stores a purchase as an event row with the payment details in props", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ events: [purchase] }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 1 });
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      site_id: "s1",
      type: "purchase",
      name: "purchase",
      visitor_id: "anon-1",
      user_id: "u1",
      ts: "2026-12-05T12:00:00.000Z",
      props: { amount_cents: 1900, currency: "USD", order_id: "ord_1" },
    });
    expect(queued[0]!.event_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("gives a retried payment the same event id, so it is counted once", async () => {
    const { deps, queued } = setup();
    await handleCollect(post({ events: [purchase] }), deps);
    await handleCollect(post({ events: [{ ...purchase, amount_cents: 1900 }] }), deps);
    expect(queued[0]!.event_id).toBe(queued[1]!.event_id);
  });

  it("keeps a refund apart from its purchase, and uses occurred_at", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ events: [purchase, { ...purchase, type: "refund", amount_cents: 500, refund_id: "r1", occurred_at: "2026-12-05T10:30:00Z" }] }), deps);
    expect(res.status).toBe(202);
    expect(queued[0]!.event_id).not.toBe(queued[1]!.event_id);
    expect(queued[1]).toMatchObject({ type: "refund", ts: "2026-12-05T10:30:00.000Z" });
  });

  it("stores a payment without a visitor id, which just leaves it unattributed", async () => {
    const { deps, queued } = setup();
    const { anonymous_id: _, ...noVisitor } = purchase;
    expect((await handleCollect(post({ events: [noVisitor] }), deps)).status).toBe(202);
    expect(queued[0]!.visitor_id).toBe("");
  });

  it.each([
    ["no key", {}],
    ["a wrong key", { authorization: "Bearer lb_rev_nope" }],
    ["the wrong scheme", { authorization: `Basic ${KEY}` }],
    ["the public project key", { "x-logbeam-key": "lb_live_x" }],
  ])("answers 401 with %s", async (_name, headers) => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ events: [purchase] }, headers), deps);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect(queued).toHaveLength(0);
  });

  it("asks for Product mode on a private site", async () => {
    const { deps, queued } = setup("private");
    const res = await handleCollect(post({ events: [purchase] }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "revenue_needs_product_mode" });
    expect(queued).toHaveLength(0);
  });

  it("names the invalid event", async () => {
    const { deps, queued } = setup();
    const res = await handleCollect(post({ events: [purchase, { ...purchase, amount_cents: 12.5 }] }), deps);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "invalid_batch", detail: expect.stringContaining("events[1]") });
    expect(queued).toHaveLength(0); // all or nothing
  });

  it("rejects bad JSON and oversized bodies", async () => {
    const { deps } = setup();
    const bad = new Request("https://collect.logbeam.io/v1/revenue", { method: "POST", headers: { authorization: `Bearer ${KEY}` }, body: "{" });
    expect((await handleCollect(bad, deps)).status).toBe(400);
    const big = new Request("https://collect.logbeam.io/v1/revenue", { method: "POST", headers: { authorization: `Bearer ${KEY}` }, body: "x".repeat(256 * 1024 + 1) });
    expect((await handleCollect(big, deps)).status).toBe(413);
  });

  it("answers 503 so the shop retries when lookup or queue is down", async () => {
    const lookup = await handleCollect(post({ events: [purchase] }), setup("product", { lookupFails: true }).deps);
    expect(lookup.status).toBe(503);
    expect(lookup.headers.get("retry-after")).toBe("5");
    const queue = await handleCollect(post({ events: [purchase] }), setup("product", { enqueueFails: true }).deps);
    expect(queue.status).toBe(503);
  });

  it("only takes POST, sends no CORS headers, and is off without a revenue lookup", async () => {
    const { deps } = setup();
    const get = await handleCollect(post({}, { authorization: `Bearer ${KEY}` }, "GET"), deps);
    expect(get.status).toBe(405);
    const ok = await handleCollect(post({ events: [purchase] }), deps);
    expect(ok.headers.get("access-control-allow-origin")).toBeNull();
    const off = await handleCollect(post({ events: [purchase] }), { ...deps, getRevenueSite: undefined });
    expect(off.status).toBe(404);
  });
});
