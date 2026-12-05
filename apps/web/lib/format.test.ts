import { describe, expect, it } from "vitest";
import { formatCount, formatDateTime, formatDuration, formatGap, formatMoney, formatRate, formatSpan, formatTime, niceTicks, percentChange } from "./format";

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
