import { describe, expect, it } from "vitest";
import { axisLabel, bucketLabel, bucketTitle, dayStart, partBucketTitle, formatCount, formatDateTime, formatDuration, formatGap, formatMoney, formatRate, formatShortDateTime, formatSpan, formatTime, niceTicks, percentChange } from "./format";

describe("format", () => {
  it("formats counts", () => {
    expect(formatCount(9999)).toBe("9,999");
    expect(formatCount(12_345)).toBe("12.3K");
  });
  it("computes change", () => {
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(5, 0)).toBeNull();
  });
  it("makes round ticks covering the max", () => {
    expect(niceTicks(87)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(0)).toEqual([0, 1]);
    const t = niceTicks(1234);
    expect(t[0]).toBe(0);
    expect(t.at(-1)!).toBeGreaterThanOrEqual(1234);
  });
});

describe("formatRate", () => {
  it("shows one decimal under 10% and none above", () => {
    expect(formatRate(0.0734)).toBe("7.3%");
    expect(formatRate(0.256)).toBe("26%");
    expect(formatRate(1)).toBe("100%");
    expect(formatRate(0)).toBe("0%");
    expect(formatRate(null)).toBe("–");
  });
  it("formats durations", () => {
    expect(formatDuration(null)).toBe("–");
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(47)).toBe("47s");
    expect(formatDuration(138)).toBe("2m 18s");
    expect(formatDuration(3900)).toBe("1h 5m");
  });
  it("formats UTC date times", () => {
    expect(formatDateTime("2026-11-27T18:23:00Z")).toBe("Nov 27, 2026, 6:23 PM");
    expect(formatTime("2026-11-27T09:05:00Z")).toBe("9:05 AM");
  });
  it("formats spans with their two largest units", () => {
    expect(formatSpan(47)).toBe("47s");
    expect(formatSpan(138)).toBe("2m 18s");
    expect(formatSpan(3 * 3600 + 5 * 60 + 9)).toBe("3h 5m");
    expect(formatSpan(8 * 86400 + 19 * 3600 + 40 * 60)).toBe("8d 19h");
    expect(formatSpan(-5)).toBe("0s");
  });
  it("describes the gap between visits", () => {
    expect(formatGap(10)).toBe("1 minute later");
    expect(formatGap(35 * 60)).toBe("35 minutes later");
    expect(formatGap(3600)).toBe("1 hour later");
    expect(formatGap(5 * 3600 + 59 * 60)).toBe("5 hours later");
    expect(formatGap(3 * 86400 + 5)).toBe("3 days later");
  });
});

describe("times in a time zone", () => {
  it("shows UTC by default and the site's zone when given", () => {
    expect(formatDateTime("2026-11-27T18:23:00Z")).toBe("Nov 27, 2026, 6:23 PM");
    expect(formatDateTime("2026-11-27T18:23:00Z", "Asia/Kolkata")).toBe("Nov 27, 2026, 11:53 PM");
    expect(formatTime("2026-11-27T18:23:00Z", "America/Los_Angeles")).toBe("10:23 AM");
  });
  it("moves the date across midnight", () => {
    expect(formatDateTime("2026-11-27T23:30:00Z", "Asia/Tokyo")).toBe("Nov 28, 2026, 8:30 AM");
  });
});

describe("formatMoney", () => {
  it("shows minor units in the currency", () => {
    expect(formatMoney(1900, "USD")).toBe("$19.00");
    expect(formatMoney(782, "EUR")).toBe("€7.82");
    expect(formatMoney(-500, "USD")).toBe("-$5.00");
  });
  it("drops the cents from 1,000 up", () => {
    expect(formatMoney(1_240_000, "USD")).toBe("$12,400");
  });
  it("shows a dash without a currency and survives a bad code", () => {
    expect(formatMoney(0, "")).toBe("–");
    expect(formatMoney(1250, "usd!")).toBe("12.50 usd!");
  });
});

describe("axisLabel", () => {
  // Last 24 hours seen at 11:53 AM in India: 12 PM yesterday to 11 AM today, in local hours.
  const times = Array.from({ length: 24 }, (_, i) => new Date(Date.parse("2026-12-09T06:30:00Z") + i * 3_600_000).toISOString());
  it("reads the hour that starts a new day as that day, so the 24 hours show where yesterday ends", () => {
    expect(axisLabel(times, 0, "hour", "Asia/Kolkata")).toBe("12 PM");
    expect(axisLabel(times, 11, "hour", "Asia/Kolkata")).toBe("11 PM");
    expect(axisLabel(times, 12, "hour", "Asia/Kolkata")).toBe("Dec 10");
    expect(axisLabel(times, 13, "hour", "Asia/Kolkata")).toBe("1 AM");
  });

  it("finds where the new day starts, so thinned labels still show it", () => {
    expect(dayStart(times, "hour", "Asia/Kolkata")).toBe(12);
    expect(dayStart(times.slice(13), "hour", "Asia/Kolkata")).toBe(0);
    expect(dayStart(times, "day", "Asia/Kolkata")).toBe(0);
  });

  it("labels days as days, and nothing past the end", () => {
    expect(axisLabel(["2026-12-08T18:30:00Z"], 0, "day", "Asia/Kolkata")).toBe("Dec 9");
    expect(axisLabel([], 3, "day")).toBe("");
  });
});

describe("week and month labels", () => {
  it("names a week by the day it starts and a month by its name", () => {
    expect(bucketLabel("2026-11-29T18:30:00Z", "week", "Asia/Kolkata")).toBe("Nov 30");
    expect(bucketTitle("2026-11-29T18:30:00Z", "week", "Asia/Kolkata")).toBe("Week of Mon, Nov 30, 2026");
    expect(bucketLabel("2026-11-30T18:30:00Z", "month", "Asia/Kolkata")).toBe("Dec 2026");
    expect(bucketTitle("2026-11-30T18:30:00Z", "month", "Asia/Kolkata")).toBe("December 2026");
  });

  it("names a short first week or month by its days", () => {
    expect(partBucketTitle("2026-09-11T18:30:00Z", "2026-09-13T18:30:00Z", "week", "Asia/Kolkata")).toBe("Sep 12 – Sep 13, 2026 (part week)");
    expect(partBucketTitle("2025-12-10T00:00:00Z", "2026-01-01T00:00:00Z", "month")).toBe("Dec 10 – Dec 31, 2025 (part month)");
  });

  it("shows the year on the first month and on January only", () => {
    const months = ["2025-11-30T18:30:00Z", "2025-12-31T18:30:00Z", "2026-01-31T18:30:00Z"];
    expect(months.map((_, i) => axisLabel(months, i, "month", "Asia/Kolkata"))).toEqual(["Dec 2025", "Jan 2026", "Feb"]);
    expect(dayStart(months, "month", "Asia/Kolkata")).toBe(0);
  });
});

describe("formatShortDateTime", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("leaves the year out for this year's times", () => {
    expect(formatShortDateTime("2026-12-10T12:20:00Z", "Asia/Kolkata", now)).toBe("Dec 10, 5:50 PM");
  });
  it("keeps the year for other years, judged in the viewer's zone", () => {
    expect(formatShortDateTime("2025-11-27T18:23:00Z", "UTC", now)).toBe("Nov 27, 2025, 6:23 PM");
    // 20:00 UTC on Dec 31 is already Jan 1 in Kolkata, the same year as `now` there.
    expect(formatShortDateTime("2025-12-31T20:00:00Z", "Asia/Kolkata", new Date("2026-01-05T00:00:00Z"))).toBe("Jan 1, 1:30 AM");
  });
});
