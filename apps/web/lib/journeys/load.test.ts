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

  it("reads 30 days up to the end, marks the goal as the conversion and counts pages before it", async () => {
    const j = (await loadJourney(stats, goals, "s1", "v1", now))!;
    expect(j.landedOn).toBe("/blog");
    expect(j.cameFrom).toBe("chatgpt.com");
    expect(j.conversion).toMatchObject({ path: "/welcome", goal: "Welcome" });
    expect(j.pagesBefore).toBe(2);
    expect(j.stepCount).toBe(3); // /later came after the conversion
  });

  it("stops at `until`", async () => {
    const j = (await loadJourney(stats, goals, "s1", "v1", new Date("2026-11-20T10:01:00Z")))!;
    expect(j.stepCount).toBe(3); // /old is inside the 30 days before this earlier end
    expect(j.conversion).toBeNull();
  });

  it("returns null for an unknown visitor", async () => {
    expect(await loadJourney(stats, goals, "s1", "nobody", now)).toBeNull();
  });

  it("asks the store for a bounded number of events", async () => {
    const calls: number[] = [];
    await loadJourney({ visitors: async () => [], visitorEvents: async (_s, _v, _f, _t, limit) => (calls.push(limit), []) }, [], "s1", "v1", now);
    expect(calls).toEqual([MAX_JOURNEY_EVENTS]);
  });
});
