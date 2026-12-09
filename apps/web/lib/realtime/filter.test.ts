import { describe, expect, it } from "vitest";
import { filterFeed, isFeedKind } from "./filter";
import type { LiveEvent } from "./types";

const ev = (over: Partial<LiveEvent>): LiveEvent => ({
  id: "1", ts: "2026-12-05T10:00:00Z", type: "pageview", name: "", path: "/", referrer: "", country: "US", device: "desktop", browser: "Chrome", visitor: "ab12cd34", visitorId: "ab12cd34ef", ...over,
});

const feed = [
  ev({ id: "1", path: "/pricing", referrer: "google.com", country: "DE" }),
  ev({ id: "2", type: "event", name: "signup_completed", path: "/welcome", referrer: "x.com" }),
  ev({ id: "3", path: "/blog/habits", referrer: "google.com", browser: "Safari" }),
];

describe("filterFeed", () => {
  it("returns everything for the all kind and an empty search", () => {
    expect(filterFeed(feed, { kind: "all", query: "  " })).toHaveLength(3);
  });

  it("filters by kind", () => {
    expect(filterFeed(feed, { kind: "event", query: "" }).map((e) => e.id)).toEqual(["2"]);
    expect(filterFeed(feed, { kind: "pageview", query: "" }).map((e) => e.id)).toEqual(["1", "3"]);
  });

  it("matches every word, case-insensitively, across fields", () => {
    expect(filterFeed(feed, { kind: "all", query: "PRICING google" }).map((e) => e.id)).toEqual(["1"]);
    expect(filterFeed(feed, { kind: "all", query: "safari" }).map((e) => e.id)).toEqual(["3"]);
    expect(filterFeed(feed, { kind: "all", query: "signup" }).map((e) => e.id)).toEqual(["2"]);
  });

  it("combines kind and search, and returns nothing when nothing matches", () => {
    expect(filterFeed(feed, { kind: "event", query: "google" })).toEqual([]);
  });

  it("recognises feed kinds", () => {
    expect(isFeedKind("event")).toBe(true);
    expect(isFeedKind("nope")).toBe(false);
  });
});
