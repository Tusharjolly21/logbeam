import { describe, expect, it } from "vitest";
import { beforeTracking, comparedWith, notCountedPoints, trackingSinceLabel } from "./period";

const range = (start: string, end: string, timeZone = "UTC") => ({ preset: "custom" as const, start: new Date(start), end: new Date(end), interval: "day" as const, timeZone });

describe("comparedWith", () => {
  it("names days for longer periods, last day inclusive", () => {
    expect(comparedWith(range("2026-11-25T00:00:00Z", "2026-12-02T00:00:00Z"))).toBe("Compared with Nov 25 – Dec 1, 2026");
  });

  it("names times for a partial day, in the site's time zone", () => {
    expect(comparedWith(range("2026-12-07T00:00:00Z", "2026-12-07T14:20:00Z"))).toBe("Compared with Dec 7, 12:00 AM – 2:20 PM UTC");
    expect(comparedWith(range("2026-12-07T05:00:00Z", "2026-12-07T19:20:00Z", "America/New_York"))).toBe("Compared with Dec 7, 12:00 AM – 2:20 PM UTC−5");
  });

  it("reads India's today the way the person sees it, on the same 12-hour clock as the rest of the dashboard", () => {
    // Today at 11:53 AM in India is compared with yesterday 12:00 AM to 11:53 AM there.
    expect(comparedWith(range("2026-12-08T18:30:00Z", "2026-12-09T06:23:00Z", "Asia/Kolkata"))).toBe("Compared with Dec 9, 12:00 AM – 11:53 AM UTC+5:30");
  });

  it("names both days for a window across midnight", () => {
    expect(comparedWith(range("2026-12-06T23:50:00Z", "2026-12-07T00:20:00Z"))).toBe("Compared with Dec 6, 11:50 PM – Dec 7, 12:20 AM UTC");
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
    expect(trackingSinceLabel(new Date("2026-12-09T10:40:00Z"), "Asia/Kolkata")).toBe("Dec 9 at 4:10 PM UTC+5:30");
  });
});

describe("notCountedPoints", () => {
  const days = ["2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"].map((d) => `${d}T00:00:00.000Z`);
  const since = new Date("2026-12-09T10:41:00Z");

  it("counts the days that ended before the first visit", () => {
    expect(notCountedPoints(days, [0, 0, 0, 0, 0, 40, 73], since, "day")).toBe(5);
  });

  it("stops at the first point with data, such as imported history", () => {
    expect(notCountedPoints(days, [0, 0, 12, 0, 0, 40, 73], since, "day")).toBe(2);
  });

  it("is 0 when the period starts after counting began, and covers a whole chart counted later", () => {
    expect(notCountedPoints(days, [5, 3, 4, 2, 6, 40, 73], new Date("2026-12-01T00:00:00Z"), "day")).toBe(0);
    expect(notCountedPoints(days, [0, 0, 0, 0, 0, 0, 0], new Date("2026-12-12T00:00:00Z"), "day")).toBe(7);
  });

  it("works on hours", () => {
    const hours = ["08:00", "09:00", "10:00", "11:00"].map((h) => `2026-12-09T${h}:00.000Z`);
    expect(notCountedPoints(hours, [0, 0, 3, 5], since, "hour")).toBe(2);
  });

  it("works on weeks, the last one ending on Monday in the site's time zone", () => {
    const weeks = ["2026-11-15T18:30:00.000Z", "2026-11-22T18:30:00.000Z", "2026-11-29T18:30:00.000Z"];
    expect(notCountedPoints(weeks, [0, 0, 9], since, "week", "Asia/Kolkata")).toBe(2);
    // Counting began after the last week ended: every point is before it.
    expect(notCountedPoints(weeks, [0, 0, 0], new Date("2026-12-06T18:30:00Z"), "week", "Asia/Kolkata")).toBe(3);
    expect(notCountedPoints(weeks, [0, 0, 0], new Date("2026-12-06T18:29:00Z"), "week", "Asia/Kolkata")).toBe(2);
  });
});
