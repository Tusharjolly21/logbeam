import { describe, expect, it } from "vitest";
import { buckets, PRESETS, previousRange, resolveRange } from "./range";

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
    expect(y.interval).toBe("day");
    const t = resolveRange({ range: "24m" }, now);
    expect(t.preset).toBe("24m");
    expect((t.end.getTime() - t.start.getTime()) / 86_400_000).toBe(730);
  });

  it("offers the new presets in the picker menu", () => {
    expect(PRESETS.map((p) => p.value)).toEqual(["today", "yesterday", "7d", "30d", "90d", "12m", "24m"]);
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
