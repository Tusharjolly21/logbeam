import { describe, expect, it } from "vitest";
import { createMemoryRateLimiter } from "./limiter";
import { change, toPeriod } from "./tools";

describe("rate limiter", () => {
  it("allows max hits per window per key, then reports seconds to wait", () => {
    let t = 0;
    const l = createMemoryRateLimiter(2, 10_000, () => t);
    expect([l.hit("a"), l.hit("a"), l.hit("b")]).toEqual([0, 0, 0]);
    t = 2500;
    expect(l.hit("a")).toBe(8);
    t = 10_000;
    expect(l.hit("a")).toBe(0);
  });
});

describe("helpers", () => {
  it("change is null without a baseline and rounded to one decimal", () => {
    expect(change(5, 0)).toBeNull();
    expect(change(2, 3)).toBe(-33.3);
    expect(change(150, 100)).toBe(50);
  });
  it("toPeriod defaults to 7d and prefers explicit days", () => {
    expect(toPeriod({})).toEqual({ preset: "7d" });
    expect(toPeriod({ period: "today", from: "2026-01-01", to: "2026-01-02" })).toEqual({ from: "2026-01-01", to: "2026-01-02" });
    expect(typeof toPeriod({ to: "2026-01-02" })).toBe("string");
  });
});
