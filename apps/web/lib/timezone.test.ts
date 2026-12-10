import { describe, expect, it } from "vitest";
import { addDays, bucketStart, formatLocalDate, isValidTimeZone, localDate, localDayKey, localFields, startOfLocalDay, weekdayMonday0 } from "./timezone";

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

describe("local days and buckets", () => {
  it("keys an instant by its local day", () => {
    expect(localDayKey("2026-12-04T20:00:00.000Z", "UTC")).toBe("2026-12-04");
    expect(localDayKey("2026-12-04T20:00:00.000Z", "Asia/Kolkata")).toBe("2026-12-05");
    expect(localDayKey("2026-12-04T05:00:00.000Z", "America/Los_Angeles")).toBe("2026-12-03");
    // The hour the clocks go back in New York: 05:30 UTC is 01:30 EDT... then EST; still Nov 1.
    expect(localDayKey("2026-11-01T05:30:00.000Z", "America/New_York")).toBe("2026-11-01");
    expect(localDayKey("2026-11-01T03:59:59.999Z", "America/New_York")).toBe("2026-10-31");
  });

  it("finds the start of the local hour and day", () => {
    const t = Date.parse("2026-12-04T20:10:00Z");
    expect(new Date(bucketStart(t, "hour", "Asia/Kolkata")).toISOString()).toBe("2026-12-04T19:30:00.000Z");
    expect(new Date(bucketStart(t, "day", "Asia/Kolkata")).toISOString()).toBe("2026-12-04T18:30:00.000Z");
    expect(new Date(bucketStart(t, "hour", "UTC")).toISOString()).toBe("2026-12-04T20:00:00.000Z");
    expect(new Date(bucketStart(t, "day", "America/Los_Angeles")).toISOString()).toBe("2026-12-04T08:00:00.000Z");
  });

  it("finds the start of the local week (Monday) and month", () => {
    // Saturday Dec 5, 01:40 in India.
    const t = Date.parse("2026-12-04T20:10:00Z");
    expect(new Date(bucketStart(t, "week", "Asia/Kolkata")).toISOString()).toBe("2026-11-29T18:30:00.000Z");
    expect(new Date(bucketStart(t, "month", "Asia/Kolkata")).toISOString()).toBe("2026-11-30T18:30:00.000Z");
    // Still Friday Dec 4 in UTC, and a Monday stays its own week.
    expect(new Date(bucketStart(t, "week", "UTC")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(new Date(bucketStart(Date.parse("2026-11-30T00:00:00Z"), "week", "UTC")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    // Sunday 23:59 belongs to the week before.
    expect(new Date(bucketStart(Date.parse("2026-12-06T23:59:00Z"), "week", "UTC")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    // A month that starts on summer time in New York and a week across the change.
    expect(new Date(bucketStart(Date.parse("2026-11-15T12:00:00Z"), "month", "America/New_York")).toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(new Date(bucketStart(Date.parse("2026-11-04T12:00:00Z"), "week", "America/New_York")).toISOString()).toBe("2026-11-02T05:00:00.000Z");
  });

  it("does calendar arithmetic on local dates", () => {
    expect(addDays({ year: 2026, month: 12, day: 30 }, 3)).toEqual({ year: 2027, month: 1, day: 2 });
    expect(formatLocalDate(localDate(new Date("2026-12-04T20:00:00Z"), "Asia/Kolkata"))).toBe("2026-12-05");
  });
});
