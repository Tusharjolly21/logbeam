import { describe, expect, it } from "vitest";
import { binomialTail, higherThan, shareStandsOut, threshold } from "./significance";

describe("binomialTail", () => {
  it("matches hand-worked exact values", () => {
    // P(X >= 8), X ~ Bin(10, 0.5) = (45 + 10 + 1) / 1024.
    expect(binomialTail(8, 10, 0.5, "above")).toBeCloseTo(56 / 1024, 12);
    // P(X <= 0), X ~ Bin(20, 0.1) = 0.9^20.
    expect(binomialTail(0, 20, 0.1, "below")).toBeCloseTo(0.9 ** 20, 12);
    // The two tails around a value add up to 1 + P(X = k).
    const k = 7;
    const both = binomialTail(k, 30, 0.3, "above") + binomialTail(k, 30, 0.3, "below");
    expect(both).toBeGreaterThan(1);
    expect(binomialTail(0, 30, 0.3, "above")).toBeCloseTo(1, 12);
  });

  it("stays exact for large counts", () => {
    // Mean 500, sd ~15.8: 600 or more is over 6 sd away.
    expect(binomialTail(600, 1000, 0.5, "above")).toBeLessThan(1e-9);
    expect(binomialTail(500, 1000, 0.5, "above")).toBeCloseTo(0.5126, 3);
  });

  it("refuses counts that make no sense", () => {
    expect(() => binomialTail(11, 10, 0.5, "above")).toThrow(RangeError);
    expect(() => binomialTail(1.5, 10, 0.5, "above")).toThrow(RangeError);
  });
});

describe("threshold", () => {
  it("splits 1% across the tries", () => {
    expect(threshold(1)).toBeCloseTo(0.01);
    expect(threshold(8)).toBeCloseTo(0.00125);
    expect(threshold(0)).toBeCloseTo(0.01);
  });
});

describe("higherThan", () => {
  it("passes a big gap on enough sessions", () => {
    expect(higherThan({ hits: 72, total: 100 }, { hits: 410, total: 1000 }, 1)).toBe(true);
  });

  it("fails the same rates on too few sessions", () => {
    expect(higherThan({ hits: 7, total: 10 }, { hits: 4, total: 10 }, 1)).toBe(false);
  });

  it("fails when the group is lower, not higher", () => {
    expect(higherThan({ hits: 41, total: 100 }, { hits: 720, total: 1000 }, 1)).toBe(false);
  });

  it("gets stricter with more tries", () => {
    // z ~ 2.7: p ~ 0.007, under 1% for one try, over 0.125% for eight.
    const group = { hits: 60, total: 100 };
    const rest = { hits: 450, total: 1000 };
    expect(higherThan(group, rest, 1)).toBe(true);
    expect(higherThan(group, rest, 8)).toBe(false);
  });

  it("never passes when either side has under 5 hits or misses", () => {
    expect(higherThan({ hits: 98, total: 100 }, { hits: 3, total: 1000 }, 1)).toBe(false);
  });
});

describe("shareStandsOut", () => {
  it("finds 8 of 20 buyers from a source with 10% of visits", () => {
    // P(X >= 8 | n = 20, p = 0.1) ~ 0.0004.
    expect(shareStandsOut(8, 20, 0.1, "above", 1)).toBe(true);
  });

  it("does not call 4 of 20 out of line for a 10% source", () => {
    // P(X >= 4) ~ 0.13.
    expect(shareStandsOut(4, 20, 0.1, "above", 1)).toBe(false);
  });

  it("finds too few: 0 of 40 buyers from a source with 30% of visits", () => {
    expect(shareStandsOut(0, 40, 0.3, "below", 1)).toBe(true);
    expect(shareStandsOut(0, 10, 0.3, "below", 1)).toBe(false);
  });

  it("is false for shares it cannot test", () => {
    expect(shareStandsOut(3, 0, 0.1, "above", 1)).toBe(false);
    expect(shareStandsOut(3, 10, 0, "above", 1)).toBe(false);
    expect(shareStandsOut(3, 10, 1, "above", 1)).toBe(false);
  });
});
