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
  it("says a visit came back from checkout, without naming the checkout as where it came from", () => {
    const j = buildJourney([
      view(at("09:00:00"), "/pricing", { referrer: "google.com" }),
      view(at("10:00:00"), "/thanks", { referrer: "checkout.dodopayments.com" }),
    ])!;
    expect(j.cameFrom).toBe("google.com");
    expect(j.visits.map((v) => [v.referrer, v.fromCheckout])).toEqual([["google.com", false], ["", true]]);
  });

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

  it("says where the visitor is now, as the live feed does, and lists every country latest first", () => {
    const j = buildJourney([
      view(at("11:29:53", "2026-12-17"), "/blocks/step-flow", { country: "GB", browser: "Firefox" }),
      view(at("11:31:00", "2026-12-17"), "/blocks", { country: "GB", browser: "Firefox" }),
      view(at("01:04:33", "2026-12-18"), "/live-preview/step-flow", { country: "FI", browser: "Firefox" }),
      view(at("01:05:00", "2026-12-18"), "/live-preview/step-flow", { type: "event", name: "copy", country: "" }),
    ])!;
    expect(j.country).toBe("FI");
    expect(j.countries).toEqual(["FI", "GB"]);
  });

  it("keeps an earlier country when the latest event has none, and a single country once", () => {
    const j = buildJourney([view(at("09:00:00"), "/", { country: "DE" }), view(at("09:00:10"), "/a", { country: "" })])!;
    expect(j).toMatchObject({ country: "DE", countries: ["DE"] });
  });

  it("uses the latest device, browser and OS, not the first", () => {
    const j = buildJourney([
      view(at("09:00:00"), "/", { device: "mobile", browser: "Safari", os: "iOS" }),
      view(at("12:00:00"), "/a", { device: "desktop", browser: "Firefox", os: "Windows" }),
    ])!;
    expect(j).toMatchObject({ device: "desktop", browser: "Firefox", os: "Windows" });
  });

  it("describes where the visitor came from, landed and what they used", () => {
    const j = buildJourney(events)!;
    expect(j).toMatchObject({ firstSeen: at("10:00:00", "2026-12-01"), cameFrom: "www.bing.com", landedOn: "/blog/a", country: "IN", device: "desktop", browser: "Chrome", os: "macOS", purchase: null, goals: [] });
    expect(j.pagesBefore).toBe(5);
  });

  it("marks goal steps without ending the journey there, and lists each goal once", () => {
    const j = buildJourney([...events, custom(at("09:02:00"), "signup_completed", "/welcome")], {
      matchGoal: (e) => (e.type === "event" && e.name === "signup_completed" ? "Signup" : null),
    })!;
    expect(j.purchase).toBeNull();
    expect(j.goals).toEqual([{ goal: "Signup", ts: at("09:01:00"), path: "/welcome", afterFirstSeenSeconds: 3 * 86400 - 59 * 60 }]);
    expect(j.stepCount).toBe(7); // reaching a goal is not buying: what came after it stays
    expect(j.pagesBefore).toBe(5);
    expect(j.visits.flatMap((v) => v.steps).filter((s) => s.goal === "Signup")).toHaveLength(2);
  });

  it("ends at the first purchase and counts pages before it", () => {
    const j = buildJourney(events, { purchaseOf: (e) => (e.type === "event" && e.name === "signup_completed" ? { amount: "$49.00" } : null) })!;
    expect(j.purchase).toEqual({ ts: at("09:01:00"), path: "/welcome", amount: "$49.00", afterFirstSeenSeconds: 3 * 86400 - 59 * 60 });
    expect(j.pagesBefore).toBe(4);
    expect(j.stepCount).toBe(5); // the /welcome view after the purchase is left out
    expect(j.visits.flatMap((v) => v.steps).filter((s) => s.purchase)).toEqual([expect.objectContaining({ purchase: { amount: "$49.00" }, goal: null })]);
  });

  it("does not count the purchase step as a goal, even when a goal matches it", () => {
    const j = buildJourney(events, { matchGoal: (e) => (e.type === "event" ? "Signup" : null), purchaseOf: (e) => (e.type === "event" ? { amount: "$1.00" } : null) })!;
    expect(j.goals).toEqual([]);
    expect(j.purchase?.amount).toBe("$1.00");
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
