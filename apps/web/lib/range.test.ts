import { describe, expect, it } from "vitest";
import { bucketEnd, buckets, endOfLocalDay, intervalChoices, intervalsFor, PRESETS, previousRange, rangeBucket, rangeDays, resolveRange, spanRange } from "./range";

const now = new Date("2026-12-04T15:30:00Z");
const iso = (d: Date) => d.toISOString();

describe("resolveRange", () => {
  it("defaults to the last 7 days including today, by day", () => {
    const r = resolveRange({}, now);
    expect(r.preset).toBe("7d");
    expect(iso(r.start)).toBe("2026-11-28T00:00:00.000Z");
    expect(iso(r.end)).toBe("2026-12-05T00:00:00.000Z");
    expect(r.interval).toBe("day");
    expect(buckets(r, now)).toHaveLength(7);
  });

  it("uses hours for today and yesterday", () => {
    const t = resolveRange({ range: "today" }, now);
    expect(t.interval).toBe("hour");
    expect(buckets(t, now)).toHaveLength(16); // 00:00 to 15:00, no future hours
    expect(buckets(t, new Date("2026-12-05T01:00:00Z"))).toHaveLength(24);
    const y = resolveRange({ range: "yesterday" }, now);
    expect(iso(y.start)).toBe("2026-12-03T00:00:00.000Z");
    expect(iso(y.end)).toBe("2026-12-04T00:00:00.000Z");
  });

  it("resolves the last 24 hours as 24 hourly buckets ending with the current hour", () => {
    const r = resolveRange({ range: "24h" }, now); // 15:30 UTC
    expect(r.preset).toBe("24h");
    expect(iso(r.start)).toBe("2026-12-03T16:00:00.000Z");
    expect(iso(r.end)).toBe("2026-12-04T16:00:00.000Z");
    expect(r.interval).toBe("hour");
    const b = buckets(r, now);
    expect(b).toHaveLength(24);
    expect(iso(b[23]!)).toBe("2026-12-04T15:00:00.000Z");
  });

  it("follows local hours for the last 24 hours, including half-hour zones", () => {
    const at = new Date("2026-12-04T15:31:00Z"); // 21:01 in India (UTC+05:30)
    const r = resolveRange({ range: "24h" }, at, "Asia/Kolkata");
    expect(iso(r.start)).toBe("2026-12-03T16:30:00.000Z");
    expect(iso(r.end)).toBe("2026-12-04T16:30:00.000Z");
    expect(buckets(r, at)).toHaveLength(24);
    const ny = resolveRange({ range: "24h" }, now, "America/New_York"); // 10:30 local
    expect(iso(ny.end)).toBe("2026-12-04T16:00:00.000Z");
  });

  it("compares the last 24 hours with the 24 hours before, up to the same minute", () => {
    const r = resolveRange({ range: "24h" }, now);
    const p = previousRange(r, now);
    expect(iso(p.start)).toBe("2026-12-02T16:00:00.000Z");
    expect(iso(p.end)).toBe("2026-12-03T15:30:00.000Z");
  });

  it("keeps 24 hours across a daylight saving change", () => {
    const fallBack = new Date("2026-11-01T12:10:00Z"); // 07:10 EST, clocks went back at 06:00 UTC
    const r = resolveRange({ range: "24h" }, fallBack, "America/New_York");
    expect(iso(r.end)).toBe("2026-11-01T13:00:00.000Z");
    expect(buckets(r, fallBack)).toHaveLength(24);
  });

  it("parses custom ranges with inclusive days, swapping and clamping", () => {
    const r = resolveRange({ range: "custom", from: "2026-12-10", to: "2026-11-01" }, now);
    expect(iso(r.start)).toBe("2026-11-01T00:00:00.000Z");
    expect(iso(r.end)).toBe("2026-12-05T00:00:00.000Z"); // "to" clamped to today
  });

  it("falls back to 7 days on bad input", () => {
    expect(resolveRange({ range: "custom", from: "2026-02-30", to: "2026-03-01" }, now).preset).toBe("7d");
    expect(resolveRange({ range: "custom", from: "x" }, now).preset).toBe("7d");
    expect(resolveRange({ range: "forever" }, now).preset).toBe("7d");
  });

  it("caps very long custom ranges", () => {
    const r = resolveRange({ range: "custom", from: "2000-01-01", to: "2026-12-04" }, now);
    expect((r.end.getTime() - r.start.getTime()) / 86_400_000).toBe(731);
  });

  it("resolves 12 and 24 month presets as whole days ending today", () => {
    const y = resolveRange({ range: "12m" }, now);
    expect(y.preset).toBe("12m");
    expect(iso(y.start)).toBe("2025-12-05T00:00:00.000Z");
    expect(iso(y.end)).toBe("2026-12-05T00:00:00.000Z");
    expect(y.interval).toBe("month");
    const t = resolveRange({ range: "24m" }, now);
    expect(t.preset).toBe("24m");
    expect((t.end.getTime() - t.start.getTime()) / 86_400_000).toBe(730);
  });

  it("offers the new presets in the picker menu", () => {
    expect(PRESETS.map((p) => p.value)).toEqual(["24h", "today", "yesterday", "7d", "30d", "90d", "12m", "24m"]);
    expect(PRESETS[0]!.label).toBe("Last 24 hours");
  });

  it("builds the previous period of equal length", () => {
    const r = resolveRange({ range: "30d" }, now);
    const p = previousRange(r, new Date("2026-12-10T00:00:00Z"));
    expect(p.end.getTime()).toBe(r.start.getTime());
    expect(r.start.getTime() - p.start.getTime()).toBe(30 * 86_400_000);
  });

  it("compares an in-progress range with the same elapsed time before it", () => {
    const p = previousRange(resolveRange({ range: "today" }, now), now);
    expect(iso(p.start)).toBe("2026-12-03T00:00:00.000Z");
    expect(iso(p.end)).toBe("2026-12-03T15:30:00.000Z");
  });
});

describe("ranges in a site's time zone", () => {
  const now = new Date("2026-12-04T20:00:00Z"); // Saturday 01:30 in Kolkata, Friday 12:00 in Los Angeles

  it("starts today at local midnight", () => {
    const k = resolveRange({ range: "today" }, now, "Asia/Kolkata");
    expect([iso(k.start), iso(k.end), k.interval, k.timeZone]).toEqual(["2026-12-04T18:30:00.000Z", "2026-12-05T18:30:00.000Z", "hour", "Asia/Kolkata"]);
    const la = resolveRange({ range: "yesterday" }, now, "America/Los_Angeles");
    expect([iso(la.start), iso(la.end)]).toEqual(["2026-12-03T08:00:00.000Z", "2026-12-04T08:00:00.000Z"]);
  });

  it("counts the last N local days, today included, and custom local days", () => {
    const week = resolveRange({ range: "7d" }, now, "Asia/Kolkata");
    expect([iso(week.start), iso(week.end)]).toEqual(["2026-11-28T18:30:00.000Z", "2026-12-05T18:30:00.000Z"]);
    const custom = resolveRange({ range: "custom", from: "2026-11-01", to: "2026-12-31" }, now, "America/Los_Angeles");
    // Clamped to today in Los Angeles (Dec 4), which ends at 08:00 UTC on Dec 5.
    expect([iso(custom.start), iso(custom.end)]).toEqual(["2026-11-01T07:00:00.000Z", "2026-12-05T08:00:00.000Z"]);
  });

  it("gives one bucket per local day across a daylight saving change", () => {
    const r = resolveRange({ range: "custom", from: "2026-11-01", to: "2026-11-02" }, now, "America/New_York");
    expect(r.interval).toBe("hour"); // 49 hours: the day the clocks go back has 25
    const days = resolveRange({ range: "custom", from: "2026-10-31", to: "2026-11-03" }, now, "America/New_York");
    expect(buckets(days, now).map(iso)).toEqual(["2026-10-31T04:00:00.000Z", "2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z", "2026-11-03T05:00:00.000Z"]);
  });

  it("names the first and last local day for the date inputs", () => {
    expect(rangeDays(resolveRange({ range: "7d" }, now, "Asia/Kolkata"))).toEqual({ first: "2026-11-29", last: "2026-12-05" });
    expect(rangeDays(resolveRange({ range: "yesterday" }, now))).toEqual({ first: "2026-12-03", last: "2026-12-03" });
  });

  it("puts hour buckets on local hours, also in half-hour zones", () => {
    const k = resolveRange({ range: "today" }, now, "Asia/Kolkata");
    expect(buckets(k, now).map(iso)).toEqual(["2026-12-04T18:30:00.000Z", "2026-12-04T19:30:00.000Z"]);
  });
});

describe("spanRange and endOfLocalDay", () => {
  it("builds an exact range and finds the end of a local day", () => {
    expect(spanRange(new Date(0), new Date(1), "Asia/Kolkata")).toEqual({ preset: "custom", start: new Date(0), end: new Date(1), interval: "day", timeZone: "Asia/Kolkata" });
    expect(iso(endOfLocalDay(new Date("2026-12-04T20:00:00Z"), "Asia/Kolkata"))).toBe("2026-12-05T18:30:00.000Z");
  });
});

describe("weeks and months for long ranges", () => {
  it("picks hours, days, weeks or months by the length of the range", () => {
    const interval = (range: string) => resolveRange({ range }, now).interval;
    expect(["24h", "today", "7d", "30d", "90d", "12m", "24m"].map(interval)).toEqual(["hour", "hour", "day", "day", "week", "month", "month"]);
    expect(resolveRange({ range: "custom", from: "2026-06-01", to: "2026-11-30" }, now).interval).toBe("week");
    expect(resolveRange({ range: "custom", from: "2026-01-01", to: "2026-11-30" }, now).interval).toBe("month");
  });

  it("offers the other groupings that still read well, finest first", () => {
    const choices = (range: string) => intervalChoices(resolveRange({ range }, now));
    expect(choices("today")).toEqual(["hour"]);
    expect(choices("7d")).toEqual(["hour", "day"]);
    expect(choices("30d")).toEqual(["day", "week"]);
    expect(choices("90d")).toEqual(["day", "week", "month"]);
    expect(choices("12m")).toEqual(["day", "week", "month"]);
    expect(intervalsFor(new Date(0), new Date(90 * 86_400_000))[0]).toBe("week");
  });

  it("takes ?interval= when the range offers it, and ignores it otherwise", () => {
    expect(resolveRange({ range: "90d", interval: "day" }, now).interval).toBe("day");
    expect(resolveRange({ range: "12m", interval: "week" }, now).interval).toBe("week");
    expect(resolveRange({ range: "today", interval: "month" }, now).interval).toBe("hour");
    expect(resolveRange({ range: "90d", interval: "minute" }, now).interval).toBe("week");
  });

  it("starts weeks on Monday, the first one cut to the start of the range", () => {
    // 90 days ending Friday Dec 4: from Sunday Sep 6.
    const r = resolveRange({ range: "90d" }, now);
    const b = buckets(r, now).map(iso);
    expect(b[0]).toBe("2026-09-06T00:00:00.000Z");
    expect(b[1]).toBe("2026-09-07T00:00:00.000Z");
    expect(b.at(-1)).toBe("2026-11-30T00:00:00.000Z");
    expect(b).toHaveLength(14);
  });

  it("follows the site's weeks and months, so India's start at its own midnight", () => {
    const r = resolveRange({ range: "12m" }, now, "Asia/Kolkata");
    const b = buckets(r, now).map(iso);
    // Dec 5, 2025 to Dec 5, 2026 in India: a part December, then whole months, then the December so far.
    expect(b[0]).toBe("2025-12-04T18:30:00.000Z");
    expect(b[1]).toBe("2025-12-31T18:30:00.000Z");
    expect(b.at(-1)).toBe("2026-11-30T18:30:00.000Z");
    expect(b).toHaveLength(13);
  });

  it("puts an instant in its bucket and finds where each bucket ends", () => {
    const r = resolveRange({ range: "90d" }, now);
    expect(iso(new Date(rangeBucket(Date.parse("2026-09-06T12:00:00Z"), r)))).toBe("2026-09-06T00:00:00.000Z");
    expect(iso(new Date(rangeBucket(Date.parse("2026-10-14T12:00:00Z"), r)))).toBe("2026-10-12T00:00:00.000Z");
    expect(iso(new Date(bucketEnd(Date.parse("2026-10-14T12:00:00Z"), "week", "UTC")))).toBe("2026-10-19T00:00:00.000Z");
    expect(iso(new Date(bucketEnd(Date.parse("2026-12-14T12:00:00Z"), "month", "Asia/Kolkata")))).toBe("2026-12-31T18:30:00.000Z");
    expect(iso(new Date(bucketEnd(Date.parse("2026-12-14T12:10:00Z"), "hour", "UTC")))).toBe("2026-12-14T13:00:00.000Z");
    expect(iso(new Date(bucketEnd(Date.parse("2026-11-01T12:00:00Z"), "day", "America/New_York")))).toBe("2026-11-02T05:00:00.000Z");
  });
});
