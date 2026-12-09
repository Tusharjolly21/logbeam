import { describe, expect, it } from "vitest";
import { MemoryRealtime, type LiveStoredEvent } from "./memory";
import { HISTORY_MINUTES } from "./types";
import { visitorLabel } from "../journeys/label";

const now = new Date("2026-12-04T10:30:20Z");
const ago = (s: number) => new Date(now.getTime() - s * 1000).toISOString();

let n = 0;
function ev(over: Partial<LiveStoredEvent>): LiveStoredEvent {
  n++;
  return {
    event_id: `e${n}`,
    site_id: "s1",
    ts: ago(10),
    type: "pageview",
    name: "page_view",
    host: "example.com",
    path: "/",
    referrer: "",
    country: "DE",
    device: "desktop",
    browser: "Firefox",
    visitor_id: "visitor-aaaaaaaa",
    ...over,
  };
}

describe("MemoryRealtime", () => {
  it("counts visitors with a page view or custom event in the last 5 minutes", async () => {
    const s = await MemoryRealtime.of([
      ev({ visitor_id: "a", ts: ago(30) }),
      ev({ visitor_id: "a", ts: ago(20), path: "/pricing" }),
      ev({ visitor_id: "b", ts: ago(299), type: "event", name: "signup_completed" }),
      ev({ visitor_id: "c", ts: ago(301) }), // just outside the window
      ev({ visitor_id: "d", ts: ago(5), type: "identify" }), // not activity
      ev({ visitor_id: "e", ts: ago(5), site_id: "other" }),
    ]).snapshot("s1", now);
    expect(s.visitors).toBe(2);
    expect(s.pageviews).toBe(2);
    expect(s.windowMinutes).toBe(5);
  });

  it("counts a retried event once and ignores events after now", async () => {
    const s = await MemoryRealtime.of([
      ev({ event_id: "x", ts: ago(40) }),
      ev({ event_id: "x", ts: ago(39) }),
      ev({ event_id: "future", ts: new Date(now.getTime() + 60_000).toISOString() }),
    ]).snapshot("s1", now);
    expect(s.pageviews).toBe(1);
    expect(s.feed.map((e) => e.id)).toEqual(["x"]);
    expect(s.feed[0]!.ts).toBe(ago(39));
  });

  it("places each active visitor on their latest page", async () => {
    const s = await MemoryRealtime.of([
      ev({ visitor_id: "a", ts: ago(100), path: "/" }),
      ev({ visitor_id: "a", ts: ago(10), path: "/pricing" }),
      ev({ visitor_id: "b", ts: ago(50), path: "/pricing" }),
      ev({ visitor_id: "c", ts: ago(50), path: "/docs" }),
      ev({ visitor_id: "c", ts: ago(5), type: "event", name: "copy", path: "/blog" }), // events do not move the visitor
    ]).snapshot("s1", now);
    expect(s.pages).toEqual([
      { path: "/pricing", visitors: 2 },
      { path: "/docs", visitors: 1 },
    ]);
  });

  it("places each active visitor in the country of their latest event, leaving unknown ones out", async () => {
    const s = await MemoryRealtime.of([
      ev({ visitor_id: "a", ts: ago(100), country: "FR" }),
      ev({ visitor_id: "a", ts: ago(10), country: "US" }),
      ev({ visitor_id: "b", ts: ago(50), country: "US" }),
      ev({ visitor_id: "c", ts: ago(5), type: "event", name: "copy", country: "IN" }),
      ev({ visitor_id: "d", ts: ago(5), country: "" }),
      ev({ visitor_id: "e", ts: ago(60 * 10), country: "BR" }), // outside the active window
    ]).snapshot("s1", now);
    expect(s.countries).toEqual([
      { country: "US", visitors: 2 },
      { country: "IN", visitors: 1 },
    ]);
  });

  it("returns the feed newest first, capped, with short visitor labels and self-referrals as direct", async () => {
    const events = Array.from({ length: 5 }, (_, i) => ev({ ts: ago(60 * i + 1), referrer: i === 0 ? "example.com" : "www.google.com" }));
    events.push(ev({ ts: ago(60 * 31) })); // older than the feed history
    const s = await MemoryRealtime.of(events).snapshot("s1", now, { feedLimit: 3 });
    expect(s.feed).toHaveLength(3);
    expect(s.feed.map((e) => e.ts)).toEqual([ago(1), ago(61), ago(121)]);
    expect(s.feed[0]).toMatchObject({ type: "pageview", name: "", referrer: "", visitor: visitorLabel("visitor-aaaaaaaa"), country: "DE" });
    expect(s.feed[1]!.referrer).toBe("www.google.com");
  });

  it("keeps the name for custom events", async () => {
    const s = await MemoryRealtime.of([ev({ type: "event", name: "signup_completed", path: "/signup" })]).snapshot("s1", now);
    expect(s.feed[0]).toMatchObject({ type: "event", name: "signup_completed", path: "/signup" });
    expect(s.pageviews).toBe(0);
    expect(s.visitors).toBe(1);
  });

  it("buckets the last 30 minutes per minute, ending with the current minute", async () => {
    const s = await MemoryRealtime.of([
      ev({ visitor_id: "a", ts: "2026-12-04T10:30:05Z" }),
      ev({ visitor_id: "a", ts: "2026-12-04T10:30:10Z" }),
      ev({ visitor_id: "b", ts: "2026-12-04T10:30:15Z", type: "event", name: "x" }),
      ev({ visitor_id: "a", ts: "2026-12-04T10:01:59Z" }),
    ]).snapshot("s1", now);
    expect(s.minutes).toHaveLength(HISTORY_MINUTES);
    expect(s.minutes[0]).toEqual({ t: "2026-12-04T10:01:00.000Z", visitors: 1, pageviews: 1 });
    expect(s.minutes.at(-1)).toEqual({ t: "2026-12-04T10:30:00.000Z", visitors: 2, pageviews: 2 });
    expect(s.minutes.slice(1, -1).every((m) => m.visitors === 0)).toBe(true);
  });

  it("returns an empty snapshot for a quiet site", async () => {
    const s = await MemoryRealtime.of([]).snapshot("s1", now);
    expect(s).toMatchObject({ visitors: 0, pageviews: 0, pages: [], countries: [], feed: [], now: now.toISOString() });
  });
});
