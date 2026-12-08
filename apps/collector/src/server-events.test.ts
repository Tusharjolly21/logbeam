import { describe, expect, it } from "vitest";
import { handleCollect, type CollectorDeps, type EventRow } from "./collect";

const KEY = `lb_rev_${"A".repeat(43)}`;
const now = new Date("2026-12-08T12:00:00Z");

function setup(opts: { mode?: "private" | "product"; enqueueFails?: boolean; lookupFails?: boolean; allow?: boolean; withinPlan?: boolean } = {}) {
  const queued: EventRow[] = [];
  const limited: string[] = [];
  const deps: CollectorDeps = {
    getSite: async () => null,
    getRevenueSite: async (k) => {
      if (opts.lookupFails) throw new Error("db down");
      return k === KEY ? { id: "s1", mode: opts.mode ?? "product" } : null;
    },
    enqueue: async (rows) => {
      if (opts.enqueueFails) throw new Error("queue down");
      queued.push(...rows);
    },
    allowRequest: (siteId, ip) => {
      limited.push(`${siteId}|${ip}`);
      return opts.allow ?? true;
    },
    allowCollection: () => opts.withinPlan ?? true,
    hashSecret: "secret",
    now: () => now,
  };
  return { deps, queued, limited };
}

const post = (body: unknown, headers: Record<string, string> = { authorization: `Bearer ${KEY}`, "cf-connecting-ip": "203.0.113.9" }, method = "POST") =>
  new Request("https://collect.logbeam.io/v1/server-events", { method, headers, body: method === "POST" ? JSON.stringify(body) : undefined });
const renewed = { name: "subscription_renewed", anonymous_id: "anon-1", user_id: "u1", event_id: "inv_42", url: "https://app.example.com/billing?utm_source=x&token=secret", props: { plan: "pro" } };

describe("POST /v1/server-events", () => {
  it("stores a custom event for the browser's visitor, with only host and path of the page", async () => {
    const { deps, queued, limited } = setup();
    const res = await handleCollect(post({ events: [renewed] }), deps);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 1 });
    expect(queued[0]).toMatchObject({
      site_id: "s1", type: "event", name: "subscription_renewed", visitor_id: "anon-1", user_id: "u1",
      host: "app.example.com", path: "/billing", ts: "2026-12-08T12:00:00.000Z", props: { plan: "pro" },
      country: "", device: "", browser: "", os: "", referrer: "",
    });
    expect(JSON.stringify(queued[0])).not.toContain("secret");
    expect(limited).toEqual(["s1|203.0.113.9"]);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("stores a retry with the same event_id under the same id, and uses occurred_at", async () => {
    const { deps, queued } = setup();
    await handleCollect(post({ events: [renewed] }), deps);
    await handleCollect(post({ events: [{ ...renewed, occurred_at: "2026-12-08T11:00:00Z" }] }), deps);
    expect(queued[0]!.event_id).toBe(queued[1]!.event_id);
    expect(queued[1]!.ts).toBe("2026-12-08T11:00:00.000Z");
  });

  it("counts a user-only event under one id per user", async () => {
    const { deps, queued } = setup();
    await handleCollect(post({ events: [{ name: "export_done", user_id: "u1" }, { name: "export_done", user_id: "u1" }] }), deps);
    expect(queued.map((r) => r.visitor_id)).toEqual(["user:u1", "user:u1"]);
    expect(queued[0]!.event_id).not.toBe(queued[1]!.event_id);
  });

  it("checks the key, the method and the site's mode", async () => {
    expect((await handleCollect(post({ events: [renewed] }, {}), setup().deps)).status).toBe(401);
    expect((await handleCollect(post({ events: [renewed] }, { authorization: "Bearer lb_rev_wrong" }), setup().deps)).status).toBe(401);
    expect((await handleCollect(post(null, { authorization: `Bearer ${KEY}` }, "GET"), setup().deps)).status).toBe(405);
    const priv = await handleCollect(post({ events: [renewed] }), setup({ mode: "private" }).deps);
    expect(priv.status).toBe(400);
    expect(await priv.json()).toMatchObject({ error: "server_events_needs_product_mode" });
    const off = { ...setup().deps, getRevenueSite: undefined };
    expect((await handleCollect(post({ events: [renewed] }), off)).status).toBe(404);
  });

  it("applies the rate limit and the plan limit before storing", async () => {
    const limited = setup({ allow: false });
    expect((await handleCollect(post({ events: [renewed] }), limited.deps)).status).toBe(429);
    const over = setup({ withinPlan: false });
    expect((await handleCollect(post({ events: [renewed] }), over.deps)).status).toBe(402);
    expect([...limited.queued, ...over.queued]).toEqual([]);
  });

  it("refuses bad bodies with a reason, and stores nothing from a batch with one bad event", async () => {
    const { deps, queued } = setup();
    const bad = await handleCollect(post({ events: [renewed, { name: "no_owner" }] }), deps);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "invalid_batch", detail: "events[1]: send anonymous_id or user_id, so the event belongs to someone" });
    const notJson = new Request("https://collect.logbeam.io/v1/server-events", { method: "POST", headers: { authorization: `Bearer ${KEY}` }, body: "{" });
    expect((await handleCollect(notJson, deps)).status).toBe(400);
    const huge = new Request("https://collect.logbeam.io/v1/server-events", { method: "POST", headers: { authorization: `Bearer ${KEY}` }, body: "x".repeat(300_000) });
    expect((await handleCollect(huge, deps)).status).toBe(413);
    expect(queued).toEqual([]);
  });

  it("asks the caller to retry when the lookup or the queue is down", async () => {
    expect((await handleCollect(post({ events: [renewed] }), setup({ lookupFails: true }).deps)).status).toBe(503);
    const down = await handleCollect(post({ events: [renewed] }), setup({ enqueueFails: true }).deps);
    expect(down.status).toBe(503);
    expect(down.headers.get("retry-after")).toBe("5");
  });
});
