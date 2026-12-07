import { describe, expect, it } from "vitest";
import { isDue, lastFullPeriod, nextSendTime, SEND_WINDOW_MS, sendTime } from "./period";

const at = (iso: string) => new Date(iso);
const iso = (d: Date) => d.toISOString();

describe("lastFullPeriod", () => {
  it("is last Monday to Sunday, in UTC days, whatever the weekday", () => {
    for (const now of ["2026-12-07T00:00:00Z", "2026-12-09T15:00:00Z", "2026-12-13T23:59:59Z"]) {
      const p = lastFullPeriod("weekly", at(now));
      expect([iso(p.range.start), iso(p.range.end)]).toEqual(["2026-11-30T00:00:00.000Z", "2026-12-07T00:00:00.000Z"]);
      expect([iso(p.previous.start), iso(p.previous.end)]).toEqual(["2026-11-23T00:00:00.000Z", "2026-11-30T00:00:00.000Z"]);
      expect(p.range.interval).toBe("day");
    }
  });

  it("is last calendar month, across a year and a leap February", () => {
    const jan = lastFullPeriod("monthly", at("2027-01-01T05:00:00Z"));
    expect([iso(jan.range.start), iso(jan.range.end), iso(jan.previous.start)]).toEqual(["2026-12-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z", "2026-11-01T00:00:00.000Z"]);
    const mar = lastFullPeriod("monthly", at("2028-03-15T00:00:00Z"));
    expect([iso(mar.range.start), iso(mar.previous.start), iso(mar.previous.end)]).toEqual(["2028-02-01T00:00:00.000Z", "2028-01-01T00:00:00.000Z", "2028-02-01T00:00:00.000Z"]);
  });
});

describe("sendTime", () => {
  const monday = at("2026-12-07T00:00:00Z");

  it("waits for 8 AM local where the period closes before it (Kolkata, London)", () => {
    expect(iso(sendTime(monday, "Asia/Kolkata"))).toBe("2026-12-07T02:30:00.000Z");
    expect(iso(sendTime(monday, "Europe/London"))).toBe("2026-12-07T08:00:00.000Z");
    expect(iso(sendTime(monday, "UTC"))).toBe("2026-12-07T08:00:00.000Z");
  });

  it("sends at once where it is already morning when the period closes (Sydney)", () => {
    expect(iso(sendTime(monday, "Australia/Sydney"))).toBe("2026-12-07T00:00:00.000Z");
  });

  it("waits for the next local morning west of UTC, not Sunday evening (New York, Honolulu)", () => {
    expect(iso(sendTime(monday, "America/New_York"))).toBe("2026-12-07T13:00:00.000Z");
    expect(iso(sendTime(monday, "Pacific/Honolulu"))).toBe("2026-12-07T18:00:00.000Z");
    expect(iso(sendTime(at("2026-12-01T00:00:00Z"), "America/Los_Angeles"))).toBe("2026-12-01T16:00:00.000Z");
  });
});

describe("isDue", () => {
  const period = lastFullPeriod("weekly", at("2026-12-07T10:00:00Z"));
  const longAgo = at("2026-01-01T00:00:00Z");

  it("is due from the send time until the window closes", () => {
    expect(isDue(period, "UTC", longAgo, at("2026-12-07T07:59:00Z"))).toBe(false);
    expect(isDue(period, "UTC", longAgo, at("2026-12-07T08:00:00Z"))).toBe(true);
    expect(isDue(period, "UTC", longAgo, new Date(at("2026-12-07T08:00:00Z").getTime() + SEND_WINDOW_MS - 1))).toBe(true);
    expect(isDue(period, "UTC", longAgo, new Date(at("2026-12-07T08:00:00Z").getTime() + SEND_WINDOW_MS))).toBe(false);
  });

  it("never sends a period that closed before the person subscribed", () => {
    expect(isDue(period, "UTC", at("2026-12-07T05:00:00Z"), at("2026-12-07T09:00:00Z"))).toBe(false);
    expect(isDue(period, "UTC", at("2026-12-06T23:00:00Z"), at("2026-12-07T09:00:00Z"))).toBe(true);
  });
});

describe("nextSendTime", () => {
  it("is this Monday's send time until it passes, then next Monday's", () => {
    expect(iso(nextSendTime("weekly", "UTC", at("2026-12-07T07:00:00Z")))).toBe("2026-12-07T08:00:00.000Z");
    expect(iso(nextSendTime("weekly", "UTC", at("2026-12-07T09:00:00Z")))).toBe("2026-12-14T08:00:00.000Z");
    expect(iso(nextSendTime("weekly", "America/New_York", at("2026-12-10T00:00:00Z")))).toBe("2026-12-14T13:00:00.000Z");
  });

  it("is the 1st of next month for monthly reports", () => {
    expect(iso(nextSendTime("monthly", "UTC", at("2026-12-07T09:00:00Z")))).toBe("2027-01-01T08:00:00.000Z");
    expect(iso(nextSendTime("monthly", "Asia/Kolkata", at("2026-12-31T23:00:00Z")))).toBe("2027-01-01T02:30:00.000Z");
  });
});
