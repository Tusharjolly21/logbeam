import { describe, expect, it } from "vitest";
import { MemoryStats, type StoredEvent } from "../stats/memory";
import { goalMatcher, loadJourney, MAX_JOURNEY_EVENTS } from "./load";
import type { JourneyEvent } from "./types";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (ts: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`, site_id: "s1", ts, type: "pageview", name: "page_view", host: "example.com", path, referrer: "", utm: {},
  country: "IN", device: "desktop", browser: "Chrome", os: "macOS", visitor_id: "v1", props: "{}", ...extra,
});

describe("goalMatcher", () => {
  const e = (partial: Partial<JourneyEvent>): JourneyEvent => ({ id: "1", ts: "", type: "pageview", name: "page_view", host: "", path: "/", referrer: "", country: "", device: "", browser: "", os: "", props: {}, ...partial });
  const match = goalMatcher([
    { kind: "page", match: "/welcome", name: "Welcome" },
    { kind: "event", match: "signup", name: "Signup" },
  ]);

  it("matches page goals on page views and event goals on custom events", () => {
    expect(match(e({ path: "/welcome" }))).toBe("Welcome");
    expect(match(e({ type: "event", name: "signup", path: "/x" }))).toBe("Signup");
  });

  it("does not match a page goal on a custom event, or an event goal on a page view", () => {
    expect(match(e({ type: "event", name: "other", path: "/welcome" }))).toBeNull();
    expect(match(e({ name: "signup", path: "/" }))).toBeNull();
  });
});

describe("loadJourney", () => {
  const stats = new MemoryStats([
    ev("2026-11-01T10:00:00Z", "/old"), // outside the 30 day lookback of the default end
    ev("2026-11-20T10:00:00Z", "/blog", { referrer: "chatgpt.com" }),
    ev("2026-11-20T10:00:40Z", "/pricing"),
    ev("2026-12-02T10:00:00Z", "/welcome"),
    ev("2026-12-03T10:00:00Z", "/later"),
    ev("2026-12-03T10:00:00Z", "/other-visitor", { visitor_id: "v2" }),
  ]);
  const goals = [{ kind: "page" as const, match: "/welcome", name: "Welcome" }];

  it("reads 30 days up to the end and marks goals without stopping at them", async () => {
    const j = (await loadJourney(stats, goals, "s1", "v1", now))!;
    expect(j.landedOn).toBe("/blog");
    expect(j.cameFrom).toBe("chatgpt.com");
    expect(j.purchase).toBeNull();
    expect(j.goals).toEqual([expect.objectContaining({ goal: "Welcome", path: "/welcome" })]);
    expect(j.pagesBefore).toBe(4);
    expect(j.stepCount).toBe(4); // /later stays: reaching a goal is not buying
  });

  it("stops at `until`", async () => {
    const j = (await loadJourney(stats, goals, "s1", "v1", new Date("2026-11-20T10:01:00Z")))!;
    expect(j.stepCount).toBe(3); // /old is inside the 30 days before this earlier end
    expect(j.goals).toEqual([]);
  });

  it("returns null for an unknown visitor", async () => {
    expect(await loadJourney(stats, goals, "s1", "nobody", now)).toBeNull();
  });

  it("asks the store for a bounded number of events", async () => {
    const calls: number[] = [];
    await loadJourney({ visitors: async () => [], visitorPurchases: async () => [], visitorEvents: async (_s, _v, _f, _t, limit) => (calls.push(limit), []) }, [], "s1", "v1", now);
    expect(calls).toEqual([MAX_JOURNEY_EVENTS]);
  });

  it("ends at a given payment, whatever goals the site has, and says what was paid", async () => {
    const payment = { eventId: "pay-1", visitorId: "v1", customer: "v1", ts: "2026-12-02T10:30:00Z", amountCents: 4900, currency: "USD", orderId: "ord_7", payer: { name: "Ada Buyer", email: "ada@example.com" }, charged: null };
    const j = (await loadJourney(stats, goals, "s1", "v1", now, payment))!;
    expect(j.purchase).toMatchObject({ amount: "$49.00", path: "/welcome", ts: payment.ts, payer: payment.payer });
    expect(j.goals.map((g) => g.goal)).toEqual(["Welcome"]);
    const last = j.visits.at(-1)!.steps.at(-1)!;
    expect(last).toMatchObject({ kind: "event", purchase: { amount: "$49.00" }, goal: null, props: { order: "ord_7" } });
    expect(j.pagesBefore).toBe(3); // /blog, /pricing, /welcome; /later is after the payment
  });

  it("finds the visitor's own first purchase when none is given", async () => {
    const pay = (id: string, ts: string, cents: number, visitor = "v1") =>
      ev(ts, "", { event_id: id, type: "purchase", name: "purchase", visitor_id: visitor, props: JSON.stringify({ amount_cents: cents, currency: "USD", order_id: id }) });
    const withPurchases = new MemoryStats([
      ev("2026-11-20T10:00:00Z", "/blog"),
      ev("2026-11-20T10:00:40Z", "/pricing"),
      pay("p-first", "2026-11-20T10:05:00Z", 2900),
      ev("2026-11-25T10:00:00Z", "/docs"),
      pay("p-second", "2026-11-25T10:05:00Z", 9900),
      pay("p-other", "2026-11-19T10:00:00Z", 100, "v2"),
    ]);
    const j = (await loadJourney(withPurchases, [], "s1", "v1", now))!;
    expect(j.purchase).toMatchObject({ amount: "$29.00", path: "/pricing", ts: "2026-11-20T10:05:00.000Z", afterFirstSeenSeconds: 300 });
    expect(j.stepCount).toBe(3);
  });

  it("says nothing was bought when the visitor only paid before the 30 days", async () => {
    const old = new MemoryStats([
      ev("2026-10-20T10:00:00Z", "/pricing"),
      ev("2026-10-20T10:01:00Z", "", { event_id: "p-old", type: "purchase", name: "purchase", props: JSON.stringify({ amount_cents: 500, currency: "USD" }) }),
      ev("2026-12-01T10:00:00Z", "/blog"),
    ]);
    const j = (await loadJourney(old, [], "s1", "v1", now))!;
    expect(j.purchase).toBeNull();
    expect(j.landedOn).toBe("/blog");
  });
});
