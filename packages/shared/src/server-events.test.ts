import { describe, expect, it } from "vitest";
import { revenueEventId } from "./revenue";
import { serverEventId, serverEventVisitor, validateServerEvent, validateServerEventBatch } from "./server-events";

const now = new Date("2026-12-08T12:00:00Z");
const ok = { name: "subscription_renewed", anonymous_id: "anon-1", props: { plan: "pro" } };

describe("validateServerEvent", () => {
  it("accepts an event with an anonymous id or a user id", () => {
    expect(validateServerEvent(ok, now)).toEqual({ ok: true, value: ok });
    expect(validateServerEvent({ name: "export.done", user_id: "u_1", occurred_at: "2026-12-07T09:00:00Z", url: "https://app.example.com/exports?id=1" }, now).ok).toBe(true);
  });

  it("drops fields it does not know", () => {
    const r = validateServerEvent({ ...ok, visitor_id: "spoofed", site_id: "other" }, now);
    const kept = r.ok ? Object.entries(r.value).filter(([, v]) => v !== undefined).map(([k]) => k).sort() : [];
    expect(kept).toEqual(["anonymous_id", "name", "props"]);
  });

  it.each([
    [[], "must be an object"],
    [{ ...ok, name: "1st" }, "name must start with a letter"],
    [{ ...ok, name: "page_view" }, "is reserved"],
    [{ name: "x" }, "anonymous_id or user_id"],
    [{ ...ok, event_id: "" }, "invalid event_id"],
    [{ ...ok, user_id: "x".repeat(129) }, "invalid user_id"],
    [{ ...ok, occurred_at: "yesterday" }, "ISO 8601"],
    [{ ...ok, occurred_at: "2026-12-08T12:10:00Z" }, "in the future"],
    [{ ...ok, occurred_at: "2026-11-30T12:00:00Z" }, "more than 7 days ago"],
    [{ ...ok, url: "javascript:alert(1)" }, "http(s) URL"],
    [{ ...ok, url: "not a url" }, "http(s) URL"],
    [{ ...ok, props: [1] }, "props must be an object"],
    [{ ...ok, props: { a: { b: { c: { d: { e: 1 } } } } } }, "nesting too deep"],
    [{ ...ok, props: { big: "x".repeat(1025) } }, "string too long"],
  ])("refuses %j", (input, message) => {
    const r = validateServerEvent(input, now);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toContain(message);
  });
});

describe("validateServerEventBatch", () => {
  it("needs 1 to 100 events and names the bad one", () => {
    expect(validateServerEventBatch({ events: [ok, ok] }, now).ok).toBe(true);
    expect(validateServerEventBatch({ events: [] }, now)).toEqual({ ok: false, error: "events must be a non-empty array" });
    expect(validateServerEventBatch({ events: Array(101).fill(ok) }, now)).toEqual({ ok: false, error: "at most 100 events per request" });
    expect(validateServerEventBatch({ events: [ok, { name: "x" }] }, now)).toMatchObject({ ok: false, error: expect.stringMatching(/^events\[1\]/) });
    expect(validateServerEventBatch(null, now).ok).toBe(false);
  });
});

describe("serverEventId", () => {
  it("is stable for the caller's id, scoped by site and name, and random without one", async () => {
    const a = await serverEventId("s1", { name: "renewed", event_id: "ord_1" });
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await serverEventId("s1", { name: "renewed", event_id: "ord_1" })).toBe(a);
    expect(await serverEventId("s2", { name: "renewed", event_id: "ord_1" })).not.toBe(a);
    expect(await serverEventId("s1", { name: "refunded", event_id: "ord_1" })).not.toBe(a);
    expect(await serverEventId("s1", { name: "renewed" })).not.toBe(await serverEventId("s1", { name: "renewed" }));
  });

  it("never collides with a payment's id for the same order", async () => {
    expect(await serverEventId("s1", { name: "purchase", event_id: "ord_1" })).not.toBe(await revenueEventId("s1", { type: "purchase", order_id: "ord_1" }));
  });
});

describe("serverEventVisitor", () => {
  it("prefers the browser's anonymous id and falls back to one id per user", () => {
    expect(serverEventVisitor({ anonymous_id: "anon-1", user_id: "u_1" })).toBe("anon-1");
    expect(serverEventVisitor({ user_id: "u_1" })).toBe("user:u_1");
  });
});
