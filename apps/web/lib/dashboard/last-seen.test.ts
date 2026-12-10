import { describe, expect, it } from "vitest";
import { emptyReport, lastSeenDay } from "./last-seen";

const now = new Date("2026-12-10T07:00:00Z");

describe("lastSeenDay", () => {
  it("names the day in the site's time zone", () => {
    // 20:00 UTC on Dec 9 is already Dec 10 in India.
    expect(lastSeenDay(new Date("2026-12-09T20:00:00Z"), "UTC", now)).toBe("Dec 9");
    expect(lastSeenDay(new Date("2026-12-09T20:00:00Z"), "Asia/Kolkata", now)).toBe("Dec 10");
  });

  it("adds the year when it is not this year", () => {
    expect(lastSeenDay(new Date("2025-11-02T12:00:00Z"), "UTC", now)).toBe("Nov 2, 2025");
  });
});

describe("emptyReport", () => {
  it("is quiet, with the last day, once the feature has sent data", () => {
    expect(emptyReport(new Date("2026-12-08T12:00:00Z"), "UTC", now)).toEqual({ kind: "quiet", lastDay: "Dec 8" });
  });

  it("asks to set up a feature that never sent anything", () => {
    expect(emptyReport(null, "UTC", now)).toEqual({ kind: "setup", neverSeen: true });
  });

  it("keeps the setup steps, without claiming 'never', when storage could not tell", () => {
    expect(emptyReport(undefined, "UTC", now)).toEqual({ kind: "setup", neverSeen: false });
  });
});
