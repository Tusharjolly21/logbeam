import { describe, expect, it } from "vitest";
import { beforeTracking, comparedWith, trackingSinceLabel } from "./period";

const range = (start: string, end: string, timeZone = "UTC") => ({ preset: "custom" as const, start: new Date(start), end: new Date(end), interval: "day" as const, timeZone });

describe("comparedWith", () => {
  it("names days for longer periods, last day inclusive", () => {
    expect(comparedWith(range("2026-11-25T00:00:00Z", "2026-12-02T00:00:00Z"))).toBe("Compared with Nov 25 – Dec 1, 2026");
  });

  it("names times for a partial day, in the site's time zone", () => {
    expect(comparedWith(range("2026-12-07T00:00:00Z", "2026-12-07T14:20:00Z"))).toBe("Compared with Dec 7, 12:00 AM – 2:20 PM");
    expect(comparedWith(range("2026-12-07T05:00:00Z", "2026-12-07T19:20:00Z", "America/New_York"))).toBe("Compared with Dec 7, 12:00 AM – 2:20 PM");
  });

  it("reads India's today the way the person sees it, on the same 12-hour clock as the rest of the dashboard", () => {
    // Today at 11:53 AM in India is compared with yesterday 12:00 AM to 11:53 AM there.
    expect(comparedWith(range("2026-12-08T18:30:00Z", "2026-12-09T06:23:00Z", "Asia/Kolkata"))).toBe("Compared with Dec 9, 12:00 AM – 11:53 AM");
  });

  it("names both days for a window across midnight", () => {
    expect(comparedWith(range("2026-12-06T23:50:00Z", "2026-12-07T00:20:00Z"))).toBe("Compared with Dec 6, 11:50 PM – Dec 7, 12:20 AM");
  });
});

describe("beforeTracking", () => {
  const previous = range("2026-12-08T18:30:00Z", "2026-12-09T06:23:00Z", "Asia/Kolkata");
  it("is true only when the earlier period ended before the site was added and had no visitors", () => {
    expect(beforeTracking(previous, 0, new Date("2026-12-09T10:40:00Z"))).toBe(true);
    expect(beforeTracking(previous, 0, new Date("2026-12-09T06:23:00Z"))).toBe(true);
    expect(beforeTracking(previous, 0, new Date("2026-12-09T05:00:00Z"))).toBe(false);
    // Imported history fills the earlier period, so it is a real comparison.
    expect(beforeTracking(previous, 12, new Date("2026-12-09T10:40:00Z"))).toBe(false);
  });

  it("says when counting started, in the site's own time", () => {
    expect(trackingSinceLabel(new Date("2026-12-09T10:40:00Z"), "Asia/Kolkata")).toBe("Dec 9 at 4:10 PM");
  });
});
