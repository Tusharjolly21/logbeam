import { describe, expect, it } from "vitest";
import { isBot, privateVisitorId, sanitizeUrl, validateBatch, validateEvent } from "./index";

const id = "123e4567-e89b-42d3-a456-426614174000";
const base = { event_id: id, type: "pageview", url: "https://example.com/a?utm_source=x&token=secret#frag" };

describe("validateEvent", () => {
  it("accepts a pageview", () => expect(validateEvent(base).ok).toBe(true));
  it("rejects bad uuid", () => expect(validateEvent({ ...base, event_id: "nope" }).ok).toBe(false));
  it("rejects reserved and malformed names", () => {
    expect(validateEvent({ ...base, type: "event", name: "identify" }).ok).toBe(false);
    expect(validateEvent({ ...base, type: "event", name: "1bad" }).ok).toBe(false);
    expect(validateEvent({ ...base, type: "event", name: "signup_completed", props: { plan: "pro" } }).ok).toBe(true);
  });
  it("enforces property limits", () => {
    expect(validateEvent({ ...base, type: "event", name: "x", props: { a: "y".repeat(1025) } }).ok).toBe(false);
    expect(validateEvent({ ...base, type: "event", name: "x", props: { a: { b: { c: { d: { e: 1 } } } } } }).ok).toBe(false);
    expect(validateEvent({ ...base, type: "event", name: "x", props: { n: Infinity } }).ok).toBe(false);
  });
});

describe("validateBatch", () => {
  it("requires schema_version and events", () => {
    expect(validateBatch({ schema_version: 1, events: [base] }).ok).toBe(true);
    expect(validateBatch({ schema_version: 2, events: [base] }).ok).toBe(false);
    expect(validateBatch({ schema_version: 1, events: [] }).ok).toBe(false);
  });
});

describe("privacy", () => {
  it("strips fragments and non-whitelisted params", () => {
    const r = sanitizeUrl(base.url);
    expect(r.path).toBe("/a");
    expect(r.utm).toEqual({ utm_source: "x" });
  });
  it("visitor id is stable within a day, rotates across days, differs by site", async () => {
    const d1 = new Date("2026-12-04T01:00:00Z");
    const d1b = new Date("2026-12-04T23:00:00Z");
    const d2 = new Date("2026-12-05T01:00:00Z");
    const a = await privateVisitorId("s", "site1", "1.2.3.4", "UA", d1);
    expect(await privateVisitorId("s", "site1", "1.2.3.4", "UA", d1b)).toBe(a);
    expect(await privateVisitorId("s", "site1", "1.2.3.4", "UA", d2)).not.toBe(a);
    expect(await privateVisitorId("s", "site2", "1.2.3.4", "UA", d1)).not.toBe(a);
  });
  it("detects bots", () => {
    expect(isBot("Mozilla/5.0 (compatible; GPTBot/1.0)")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605")).toBe(false);
  });
});
