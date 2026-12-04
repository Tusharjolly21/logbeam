import { describe, expect, it } from "vitest";
import { describeEvent, timeAgo, visitorDetails, visitorHue } from "./format";
import type { LiveEvent } from "./types";

const now = new Date("2026-12-04T10:30:00Z");
const base: LiveEvent = { id: "1", ts: now.toISOString(), type: "pageview", name: "", path: "/pricing", referrer: "", country: "DE", device: "mobile", browser: "Safari", visitor: "abcd1234" };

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
    expect(describeEvent({ ...base, path: "" })).toEqual({ verb: "Viewed", target: "/" });
    expect(describeEvent({ ...base, type: "event", name: "signup_completed" })).toEqual({ verb: "Event", target: "signup_completed" });
  });

  it("joins known visitor details", () => {
    expect(visitorDetails(base)).toBe("DE · Safari · mobile");
    expect(visitorDetails({ country: "", browser: "Chrome", device: "" })).toBe("Chrome");
  });

  it("gives a visitor a stable hue", () => {
    expect(visitorHue("abcd1234")).toBe(visitorHue("abcd1234"));
    expect(visitorHue("abcd1234")).toBeGreaterThanOrEqual(0);
    expect(visitorHue("abcd1234")).toBeLessThan(360);
  });
});
