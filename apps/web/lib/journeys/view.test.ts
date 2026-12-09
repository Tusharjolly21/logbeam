import { describe, expect, it } from "vitest";
import { buildJourney } from "./build";
import type { JourneyEvent } from "./types";
import { gapBetween, longestStay, sinceFirstVisit, stayRatio } from "./view";

describe("stayRatio", () => {
  it("scales by square root against the longest stay and never vanishes", () => {
    expect(stayRatio(100, 100)).toBe(1);
    expect(stayRatio(25, 100)).toBe(0.5);
    expect(stayRatio(0, 100)).toBe(0.06);
    expect(stayRatio(1, 10_000)).toBe(0.06);
    expect(stayRatio(500, 100)).toBe(1);
    expect(stayRatio(10, 0)).toBe(0.06);
  });
});

const ev = (id: string, ts: string, type: "pageview" | "event" = "pageview"): JourneyEvent => ({
  id, ts, type, name: type === "event" ? "x" : "page_view", host: "h", path: "/" + id, referrer: "", country: "", device: "", browser: "", os: "", props: {},
});

describe("journey view helpers", () => {
  const j = buildJourney([ev("a", "2026-12-01T10:00:00Z"), ev("b", "2026-12-01T10:02:00Z"), ev("c", "2026-12-01T10:02:30Z", "event"), ev("d", "2026-12-04T10:00:00Z")])!;

  it("finds the longest time on a page, ignoring custom events", () => {
    expect(longestStay(j)).toBe(120);
  });

  it("measures the gap between visits from the last step of the first", () => {
    expect(gapBetween(j.visits[0]!, j.visits[1]!)).toBe(3 * 86400 - 150);
  });
});

describe("sinceFirstVisit", () => {
  it("says how long after their first visit, in plain words", () => {
    expect(sinceFirstVisit(0)).toBe("Right when they arrived");
    expect(sinceFirstVisit(705)).toBe("11m 45s after their first visit");
  });
});
