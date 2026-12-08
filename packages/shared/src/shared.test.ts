import { describe, expect, it } from "vitest";
import { dayIn, isBot, parseUserAgent, privateVisitorId, sanitizeUrl, validateBatch, validateEvent } from "./index";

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
  it("rotates the visitor id at the site's own midnight", async () => {
    const before = new Date("2026-12-04T18:29:00Z"); // 23:59 in Kolkata
    const after = new Date("2026-12-04T18:31:00Z"); // 00:01 in Kolkata
    expect(await privateVisitorId("s", "site1", "1.2.3.4", "UA", before, "Asia/Kolkata")).not.toBe(await privateVisitorId("s", "site1", "1.2.3.4", "UA", after, "Asia/Kolkata"));
    expect(await privateVisitorId("s", "site1", "1.2.3.4", "UA", before, "UTC")).toBe(await privateVisitorId("s", "site1", "1.2.3.4", "UA", after, "UTC"));
    expect(dayIn(after, "Asia/Kolkata")).toBe("2026-12-05");
    expect(dayIn(after, "Not/AZone")).toBe("2026-12-04");
  });
  it("detects bots", () => {
    expect(isBot("Mozilla/5.0 (compatible; GPTBot/1.0)")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot("Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605")).toBe(false);
  });
});

describe("parseUserAgent", () => {
  const cases: [string, object][] = [
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", { device: "desktop", browser: "Chrome", os: "Windows" }],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", { browser: "Edge" }],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15", { device: "desktop", browser: "Safari", os: "macOS" }],
    ["Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36", { device: "mobile", browser: "Chrome", os: "Android" }],
    ["Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", { device: "tablet", os: "Android" }],
    ["Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", { device: "tablet", browser: "Chrome", os: "iOS" }],
    ["Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0", { device: "desktop", browser: "Firefox", os: "Linux" }],
  ];
  it.each(cases)("%s", (ua, expected) => expect(parseUserAgent(ua)).toMatchObject(expected));
});
