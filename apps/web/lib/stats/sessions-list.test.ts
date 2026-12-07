import { describe, expect, it } from "vitest";
import { resolveRange } from "../range";
import { MemoryStats, type StoredEvent } from "./memory";

const now = new Date("2026-12-04T15:30:00Z");
let n = 0;
const ev = (ts: string, visitor: string, path: string, extra: Partial<StoredEvent> = {}): StoredEvent => ({
  event_id: `id-${++n}`,
  site_id: "s1",
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer: "",
  utm: {},
  country: "IN",
  device: "desktop",
  browser: "Chrome",
  os: "macOS",
  visitor_id: visitor,
  props: "{}",
  ...extra,
});

describe("MemoryStats.sessions", () => {
  const phone = ev("2026-12-04T09:00:00Z", "b", "/blog", { device: "mobile", country: "US" });
  const events = [
    // Visitor a, first session: from Google with UTM tags, two pages and a custom event.
    ev("2026-12-03T10:00:00Z", "a", "/", { referrer: "www.google.com", utm: { utm_source: "google", utm_medium: "cpc", utm_campaign: "launch" } }),
    ev("2026-12-03T10:04:00Z", "a", "/pricing", { referrer: "example.com" }),
    ev("2026-12-03T10:05:30Z", "a", "/pricing", { type: "event", name: "signup" }),
    // 45 minutes later: a new session for the same visitor, direct.
    ev("2026-12-03T10:50:30Z", "a", "/docs"),
    // Visitor b: a single page view from a phone, plus a retried copy of it.
    phone,
    { ...phone },
    // Other site and other period are left out.
    ev("2026-12-04T09:10:00Z", "c", "/", { site_id: "other" }),
    ev("2026-11-20T09:10:00Z", "d", "/"),
  ];
  const stats = new MemoryStats(events);
  const range = resolveRange({ range: "7d" }, now);

  it("lists sessions newest first with entry, exit, source, UTM tags and context", async () => {
    const rows = await stats.sessions("s1", range, 10, 0);
    expect(rows.map((r) => [r.visitorId, r.start])).toEqual([
      ["b", "2026-12-04T09:00:00.000Z"],
      ["a", "2026-12-03T10:50:30.000Z"],
      ["a", "2026-12-03T10:00:00.000Z"],
    ]);
    expect(rows[2]).toEqual({
      visitorId: "a",
      start: "2026-12-03T10:00:00.000Z",
      end: "2026-12-03T10:05:30.000Z",
      durationSeconds: 330,
      pageviews: 2,
      events: 1,
      entryPath: "/",
      exitPath: "/pricing",
      source: "www.google.com",
      utmSource: "google",
      utmMedium: "cpc",
      utmCampaign: "launch",
      country: "IN",
      device: "desktop",
      browser: "Chrome",
      os: "macOS",
    });
    expect(rows[1]).toMatchObject({ entryPath: "/docs", source: "", durationSeconds: 0, pageviews: 1 });
  });

  it("counts a retried event once", async () => {
    const [b] = await stats.sessions("s1", range, 1, 0);
    expect(b).toMatchObject({ visitorId: "b", pageviews: 1, device: "mobile", country: "US" });
  });

  it("pages with limit and offset", async () => {
    expect((await stats.sessions("s1", range, 2, 1)).map((r) => r.start)).toEqual(["2026-12-03T10:50:30.000Z", "2026-12-03T10:00:00.000Z"]);
    expect(await stats.sessions("s1", range, 10, 5)).toEqual([]);
  });

  it("keeps one visitor's sessions when asked", async () => {
    expect((await stats.sessions("s1", range, 10, 0, "a")).map((r) => r.entryPath)).toEqual(["/docs", "/"]);
    expect(await stats.sessions("s1", range, 10, 0, "nobody")).toEqual([]);
  });
});
