import { describe, expect, it } from "vitest";
import { describeEvent, groupFeed, groupReferrer, ordinal, timeAgo, visitLabel, visitorDetails, visitorHue } from "./format";
import type { LiveEvent } from "./types";

const now = new Date("2026-12-04T10:30:00Z");
const base: LiveEvent = { id: "1", ts: now.toISOString(), type: "pageview", name: "", path: "/pricing", referrer: "", country: "DE", device: "mobile", browser: "Safari", visitor: "abcd1234", visitorId: "abcd1234ef" };

describe("realtime formatting", () => {
  it("formats relative times", () => {
    expect(timeAgo("2026-12-04T10:29:58Z", now)).toBe("just now");
    expect(timeAgo("2026-12-04T10:30:30Z", now)).toBe("just now");
    expect(timeAgo("2026-12-04T10:29:18Z", now)).toBe("42s ago");
    expect(timeAgo("2026-12-04T10:27:00Z", now)).toBe("3m ago");
    expect(timeAgo("2026-12-04T09:00:00Z", now)).toBe("1h ago");
  });

  it("describes page views and custom events", () => {
    expect(describeEvent(base)).toEqual({ verb: "Viewed", target: "/pricing" });
    expect(describeEvent({ ...base, path: "" })).toEqual({ verb: "Viewed", target: "Home page" });
    expect(describeEvent({ ...base, type: "event", name: "signup_completed" })).toEqual({ verb: "Did", target: "signup_completed" });
    expect(describeEvent({ ...base, type: "event", name: "outbound_click" })).toEqual({ verb: "Clicked a link to another site", target: "" });
    expect(describeEvent({ ...base, type: "event", name: "file_download" })).toEqual({ verb: "Downloaded a file", target: "" });
  });

  it("joins known visitor details", () => {
    expect(visitorDetails(base)).toBe("Germany · Safari · Mobile");
    expect(visitorDetails({ country: "", browser: "Chrome", device: "" })).toBe("Chrome");
  });

  it("gives a visitor a stable hue", () => {
    expect(visitorHue("abcd1234")).toBe(visitorHue("abcd1234"));
    expect(visitorHue("abcd1234")).toBeGreaterThanOrEqual(0);
    expect(visitorHue("abcd1234")).toBeLessThan(360);
  });

  it("groups each visitor's events into one row, ordered by their latest event", () => {
    const a1 = { ...base, id: "a1", visitorId: "a" };
    const a2 = { ...base, id: "a2", visitorId: "a" };
    const b1 = { ...base, id: "b1", visitorId: "b" };
    const a3 = { ...base, id: "a3", visitorId: "a" };
    const groups = groupFeed([b1, a1, a2, a3]);
    expect(groups.map((g) => [g.key, g.events.map((e) => e.id)])).toEqual([
      ["b", ["b1"]],
      ["a", ["a1", "a2", "a3"]],
    ]);
  });

  it("names visits and finds where the visitor came from", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st"]);
    expect(visitLabel(undefined)).toBeNull();
    expect(visitLabel(1)).toBe("First visit");
    expect(visitLabel(3)).toBe("3rd visit");
    expect(groupReferrer([{ ...base, referrer: "" }, { ...base, referrer: "x.com" }, { ...base, referrer: "google.com" }])).toBe("google.com");
    expect(groupReferrer([base])).toBe("");
    expect(groupReferrer([{ ...base, referrer: "www.google.com" }])).toBe("google.com");
  });
});
