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
});
