import { describe, expect, it } from "vitest";
import { barPercent, MIN_BAR_PERCENT } from "./bar";

describe("barPercent", () => {
  it("is the value's share of the largest value", () => {
    expect(barPercent(50, 200)).toBe(25);
    expect(barPercent(200, 200)).toBe(100);
  });

  it("shows a small value as a sliver, and nothing for zero", () => {
    expect(barPercent(1, 10_000)).toBe(MIN_BAR_PERCENT);
    expect(barPercent(0, 10)).toBe(0);
  });

  it("stays inside the row for bad input", () => {
    expect(barPercent(5, 0)).toBe(0);
    expect(barPercent(Number.NaN, 10)).toBe(0);
    expect(barPercent(20, 10)).toBe(100);
  });
});
