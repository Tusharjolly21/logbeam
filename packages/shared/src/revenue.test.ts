import { describe, expect, it } from "vitest";
import { revenueEventId, revenueProps, validateRevenueBatch, validateRevenueEvent } from "./revenue";

const now = new Date("2026-12-05T12:00:00Z");
const ok = { type: "purchase", order_id: "ord_1", amount_cents: 1900, currency: "usd", anonymous_id: "anon-1" };

describe("validateRevenueEvent", () => {
  it("accepts a purchase and upper-cases the currency", () => {
    expect(validateRevenueEvent(ok, now)).toEqual({ ok: true, value: { ...ok, currency: "USD" } });
  });

  it.each([
    [{ ...ok, type: "sale" }, "type must be"],
    [{ ...ok, order_id: undefined }, "missing order_id"],
    [{ ...ok, order_id: "" }, "invalid order_id"],
    [{ ...ok, order_id: "x".repeat(129) }, "invalid order_id"],
    [{ ...ok, amount_cents: 19.5 }, "whole number"],
    [{ ...ok, amount_cents: -1 }, "whole number"],
    [{ ...ok, amount_cents: "1900" }, "whole number"],
    [{ ...ok, amount_cents: 1e12 }, "whole number"],
    [{ ...ok, currency: "US" }, "3-letter"],
    [{ ...ok, currency: "US1" }, "3-letter"],
    [{ ...ok, type: "refund", amount_cents: 0 }, "above 0"],
    [{ ...ok, anonymous_id: 5 }, "invalid anonymous_id"],
    [{ ...ok, props: [] }, "props must be an object"],
    [{ ...ok, props: { a: { b: { c: { d: { e: 1 } } } } } }, "props:"],
    [null, "must be an object"],
  ])("rejects %j", (input, message) => {
    const r = validateRevenueEvent(input, now);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });

  it("allows a free purchase", () => {
    expect(validateRevenueEvent({ ...ok, amount_cents: 0 }, now).ok).toBe(true);
  });

  it("checks occurred_at against the backfill window and clock skew", () => {
    expect(validateRevenueEvent({ ...ok, occurred_at: "2026-12-01T00:00:00Z" }, now).ok).toBe(true);
    expect(validateRevenueEvent({ ...ok, occurred_at: "2026-12-05T12:04:00Z" }, now).ok).toBe(true);
    expect(validateRevenueEvent({ ...ok, occurred_at: "2026-12-05T12:10:00Z" }, now)).toMatchObject({ ok: false, error: "occurred_at is in the future" });
    expect(validateRevenueEvent({ ...ok, occurred_at: "2026-08-01T00:00:00Z" }, now)).toMatchObject({ ok: false });
    expect(validateRevenueEvent({ ...ok, occurred_at: "yesterday" }, now)).toMatchObject({ ok: false });
  });
});

describe("validateRevenueBatch", () => {
  it("names the event that is wrong", () => {
    expect(validateRevenueBatch({ events: [ok, { ...ok, currency: "?" }] }, now)).toEqual({ ok: false, error: "events[1]: currency must be a 3-letter ISO code like USD" });
  });
  it("needs 1 to 100 events", () => {
    expect(validateRevenueBatch({ events: [] }, now).ok).toBe(false);
    expect(validateRevenueBatch({ events: Array(101).fill(ok) }, now).ok).toBe(false);
    expect(validateRevenueBatch({ events: Array(100).fill(ok) }, now).ok).toBe(true);
    expect(validateRevenueBatch("x", now).ok).toBe(false);
  });
});

describe("revenueProps", () => {
  it("keeps extras but never lets them replace the amount, currency or order", () => {
    expect(revenueProps({ type: "purchase", order_id: "o1", amount_cents: 500, currency: "EUR", props: { plan: "pro", amount_cents: 1, currency: "XXX", order_id: "evil" } })).toEqual({
      plan: "pro", amount_cents: 500, currency: "EUR", order_id: "o1",
    });
  });
});

describe("revenueEventId", () => {
  const e = { type: "purchase", order_id: "ord_1" } as const;
  it("is a UUID and the same for a retry", async () => {
    const id = await revenueEventId("s1", e);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await revenueEventId("s1", e)).toBe(id);
  });
  it("differs by site, type, order and refund", async () => {
    const ids = await Promise.all([
      revenueEventId("s1", e),
      revenueEventId("s2", e),
      revenueEventId("s1", { ...e, type: "refund" }),
      revenueEventId("s1", { ...e, order_id: "ord_2" }),
      revenueEventId("s1", { type: "refund", order_id: "ord_1", refund_id: "r1" }),
      revenueEventId("s1", { type: "refund", order_id: "ord_1", refund_id: "r2" }),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
