import { describe, expect, it } from "vitest";
import { buildJourney } from "./build";
import { VISITOR_NAME_COUNT, visitorLabel } from "./label";
import type { JourneyEvent } from "./types";

let n = 0;
const at = (hhmmss: string, day = "2026-12-04") => `${day}T${hhmmss}Z`;
const view = (ts: string, path: string, extra: Partial<JourneyEvent> = {}): JourneyEvent => ({
  id: `e${++n}`,
  ts,
  type: "pageview",
  name: "page_view",
  host: "example.com",
  path,
  referrer: "",
  country: "IN",
  device: "desktop",
  browser: "Chrome",
  os: "macOS",
  props: {},
  ...extra,
});
const custom = (ts: string, name: string, path: string, props: Record<string, unknown> = {}) => view(ts, path, { type: "event", name, props });

describe("buildJourney", () => {
  const events = [
    view(at("10:00:00", "2026-12-01"), "/blog/a", { referrer: "www.bing.com" }),
    view(at("10:00:30", "2026-12-01"), "/pricing", { referrer: "example.com" }),
    view(at("09:00:00"), "/", { referrer: "www.bing.com" }),
    view(at("09:00:23"), "/features"),
    custom(at("09:01:00"), "signup_completed", "/welcome", { plan: "pro" }),
    view(at("09:01:10"), "/welcome"),
  ];

  it("returns null without events", () => {
    expect(buildJourney([])).toBeNull();
  });

  it("splits visits at gaps over 30 minutes and measures time on page as the gap to the next step", () => {
    const j = buildJourney(events)!;
    expect(j.visitCount).toBe(2);
    expect(j.stepCount).toBe(6);
    expect(j.visits.map((v) => v.steps.map((s) => s.path))).toEqual([["/blog/a", "/pricing"], ["/", "/features", "/welcome", "/welcome"]]);
    expect(j.visits[1]!.steps.map((s) => s.stayedSeconds)).toEqual([23, 37, 10, null]);
    expect(j.visits[0]).toMatchObject({ referrer: "www.bing.com", durationSeconds: 30 });
  });

  it("describes where the visitor came from, landed and what they used", () => {
    const j = buildJourney(events)!;
    expect(j).toMatchObject({ firstSeen: at("10:00:00", "2026-12-01"), cameFrom: "www.bing.com", landedOn: "/blog/a", country: "IN", device: "desktop", browser: "Chrome", os: "macOS", conversion: null });
    expect(j.pagesBefore).toBe(5);
  });

  it("marks the first goal match as the conversion and counts pages before it", () => {
    const j = buildJourney(events, { matchGoal: (e) => (e.type === "event" && e.name === "signup_completed" ? "Signup" : null) })!;
    expect(j.conversion).toEqual({ ts: at("09:01:00"), path: "/welcome", goal: "Signup", afterFirstSeenSeconds: 3 * 86400 - 59 * 60 });
    expect(j.pagesBefore).toBe(4);
    expect(j.stepCount).toBe(5); // the journey ends at the conversion, so the /welcome view after it is left out
    expect(j.visits.flatMap((v) => v.steps).filter((s) => s.conversion)).toHaveLength(1);
  });

  it("cuts the journey off after `until`", () => {
    const j = buildJourney(events, { until: new Date(at("09:00:30")) })!;
    expect(j.stepCount).toBe(4);
    expect(j.visits[1]!.steps.map((s) => s.path)).toEqual(["/", "/features"]);
  });

  it("counts a retried event once and ignores unordered input", () => {
    const a = view(at("10:00:00"), "/");
    const j = buildJourney([view(at("10:00:10"), "/b"), a, { ...a }])!;
    expect(j.stepCount).toBe(2);
    expect(j.landedOn).toBe("/");
  });

  it("treats the site's own host as a direct visit", () => {
    expect(buildJourney([view(at("10:00:00"), "/", { referrer: "example.com" })])!.cameFrom).toBe("");
  });

  it("handles a visitor with only custom events", () => {
    const j = buildJourney([custom(at("10:00:00"), "signup", "/signup")])!;
    expect(j).toMatchObject({ landedOn: "", pagesBefore: 0, stepCount: 1 });
  });
});

describe("visitorLabel", () => {
  it("is a stable colour-and-animal name", () => {
    expect(visitorLabel("abc")).toBe(visitorLabel("abc"));
    expect(visitorLabel("abc")).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    expect(visitorLabel("abc")).not.toBe(visitorLabel("abd"));
  });

  it("spreads ids across many names", () => {
    const names = new Set(Array.from({ length: 2000 }, (_, i) => visitorLabel(`v${i}-${i * 7919}`)));
    expect(names.size).toBeGreaterThan(VISITOR_NAME_COUNT * 0.55);
  });
});
