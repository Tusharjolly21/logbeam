import { describe, expect, it } from "vitest";
import { isValidTimeZone, localFields, startOfLocalDay, weekdayMonday0 } from "./timezone";

describe("timezone", () => {
  it("validates IANA names", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("reads wall-clock fields", () => {
    expect(localFields(new Date("2026-12-04T20:00:00Z"), "Asia/Kolkata")).toMatchObject({ year: 2026, month: 12, day: 5, hour: 1, minute: 30 });
    expect(localFields(new Date("2026-12-04T00:00:00Z"), "UTC")).toMatchObject({ day: 4, hour: 0 });
  });

  it("finds the start of a local day, including half-hour zones", () => {
    expect(startOfLocalDay({ year: 2026, month: 12, day: 5 }, "Asia/Kolkata").toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(startOfLocalDay({ year: 2026, month: 12, day: 5 }, "UTC").toISOString()).toBe("2026-12-05T00:00:00.000Z");
    expect(startOfLocalDay({ year: 2026, month: 12, day: 5 }, "America/Los_Angeles").toISOString()).toBe("2026-12-05T08:00:00.000Z");
  });

  it("handles daylight saving transitions", () => {
    // New York springs forward on 2026-03-08: that day is 23 hours long.
    const start = startOfLocalDay({ year: 2026, month: 3, day: 8 }, "America/New_York");
    const next = startOfLocalDay({ year: 2026, month: 3, day: 9 }, "America/New_York");
    expect(start.toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(next.toISOString()).toBe("2026-03-09T04:00:00.000Z");
  });

  it("lets days overflow into the previous month", () => {
    expect(startOfLocalDay({ year: 2026, month: 12, day: -3 }, "UTC").toISOString()).toBe("2026-11-27T00:00:00.000Z");
  });

  it("numbers weekdays from Monday", () => {
    expect(weekdayMonday0({ year: 2026, month: 12, day: 7 })).toBe(0); // Monday
    expect(weekdayMonday0({ year: 2026, month: 12, day: 6 })).toBe(6); // Sunday
  });
});
