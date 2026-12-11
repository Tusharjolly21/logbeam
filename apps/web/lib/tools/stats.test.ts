import { describe, expect, it } from "vitest";
import {
  abTest,
  completionsForTarget,
  conversionRate,
  criticalZ,
  formatCount,
  formatPercent,
  formatPValue,
  normalCdf,
  normalQuantile,
  parseCount,
  parsePercent,
  sampleSize,
} from "./stats";

describe("normal distribution", () => {
  it("matches published table values", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021, 6);
    expect(normalCdf(-2.5758)).toBeCloseTo(0.005, 5);
    expect(normalCdf(Infinity)).toBe(1);
    expect(normalCdf(-Infinity)).toBe(0);
  });

  it("inverts Φ", () => {
    expect(normalQuantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(normalQuantile(0.8)).toBeCloseTo(0.841621, 5);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232, 5);
    for (const p of [0.01, 0.2, 0.5, 0.7, 0.99]) expect(normalCdf(normalQuantile(p))).toBeCloseTo(p, 6);
    expect(() => normalQuantile(1)).toThrow(RangeError);
  });

  it("gives the usual critical values", () => {
    expect(criticalZ(0.9)).toBeCloseTo(1.6449, 4);
    expect(criticalZ(0.95)).toBeCloseTo(1.96, 2);
    expect(criticalZ(0.99)).toBeCloseTo(2.5758, 4);
  });
});

describe("parsing what people type", () => {
  it("reads counts with separators and refuses anything else", () => {
    expect(parseCount("12,000")).toBe(12000);
    expect(parseCount(" 12 000 ")).toBe(12000);
    expect(parseCount("0")).toBe(0);
    for (const bad of ["", "-3", "1.5", "abc", "1e5", "99999999999999999999"]) expect(parseCount(bad)).toBeNull();
  });

  it("reads percentages strictly between 0 and 100", () => {
    expect(parsePercent("5")).toBe(5);
    expect(parsePercent("2.5%")).toBe(2.5);
    expect(parsePercent(".5")).toBe(0.5);
    for (const bad of ["", "0", "100", "150", "-1", "five"]) expect(parsePercent(bad)).toBeNull();
  });
});

describe("conversionRate", () => {
  it("divides completions by visitors and brackets it with a Wilson range", () => {
    const r = conversionRate(4000, 120);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rate).toBe(0.03);
    expect(r.value.low).toBeCloseTo(0.02516, 4);
    expect(r.value.high).toBeCloseTo(0.03574, 4);
  });

  it("keeps the range inside 0..100% at the edges", () => {
    const none = conversionRate(10, 0);
    expect(none.ok && none.value.low).toBe(0);
    expect(none.ok && none.value.high).toBeCloseTo(0.2775, 4);
    const all = conversionRate(10, 10);
    expect(all.ok && all.value.high).toBe(1);
  });

  it("names what is wrong", () => {
    expect(conversionRate(0, 0)).toEqual({ ok: false, error: "visitors" });
    expect(conversionRate(10, -1)).toEqual({ ok: false, error: "conversions" });
    expect(conversionRate(10, 11)).toEqual({ ok: false, error: "too_many" });
  });

  it("counts the completions still needed for a target", () => {
    expect(completionsForTarget(4000, 120, 4)).toBe(40);
    expect(completionsForTarget(4000, 120, 3)).toBe(0);
    expect(completionsForTarget(1000, 0, 2.5)).toBe(25);
  });
});

describe("abTest", () => {
  it("runs the pooled two-proportion z-test", () => {
    const r = abTest({ visitors: 1000, conversions: 100 }, { visitors: 1000, conversions: 130 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.rateA).toBe(0.1);
    expect(r.value.rateB).toBe(0.13);
    expect(r.value.uplift).toBeCloseTo(0.3, 10);
    expect(r.value.z).toBeCloseTo(2.1027, 3);
    expect(r.value.pValue).toBeCloseTo(0.0355, 3);
    expect(r.value.significant).toBe(true);
    expect(r.value.diffLow).toBeGreaterThan(0);
    expect(r.value.smallSample).toBe(false);
  });

  it("is not significant at 99% for the same numbers, and symmetric when B is behind", () => {
    const strict = abTest({ visitors: 1000, conversions: 100 }, { visitors: 1000, conversions: 130 }, 0.99);
    expect(strict.ok && strict.value.significant).toBe(false);
    const behind = abTest({ visitors: 1000, conversions: 130 }, { visitors: 1000, conversions: 100 });
    expect(behind.ok && behind.value.z).toBeCloseTo(-2.1027, 3);
    expect(behind.ok && behind.value.diffHigh).toBeLessThan(0);
  });

  it("flags samples too small for the approximation and refuses a test with no spread", () => {
    const tiny = abTest({ visitors: 40, conversions: 2 }, { visitors: 40, conversions: 6 });
    expect(tiny.ok && tiny.value.smallSample).toBe(true);
    expect(abTest({ visitors: 100, conversions: 0 }, { visitors: 100, conversions: 0 })).toEqual({ ok: false, errors: ["no_variation"] });
    const zeroA = abTest({ visitors: 100, conversions: 0 }, { visitors: 100, conversions: 5 });
    expect(zeroA.ok && zeroA.value.uplift).toBeNull();
  });

  it("returns every input error at once", () => {
    expect(abTest({ visitors: 0, conversions: 0 }, { visitors: 10, conversions: 11 })).toEqual({ ok: false, errors: ["a_visitors", "b_too_many"] });
  });
});

describe("sampleSize", () => {
  it("matches the standard formula", () => {
    // 5% baseline, 20% relative lift (to 6%), 95% confidence, 80% power.
    const r = sampleSize({ baselinePercent: 5, effectPercent: 20 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.perVariant).toBeGreaterThan(8100);
    expect(r.value.perVariant).toBeLessThan(8200);
    expect(r.value.total).toBe(r.value.perVariant * 2);
    expect(r.value.targetRate).toBeCloseTo(0.06, 10);
    expect(r.value.days).toBeNull();
  });

  it("needs more visitors for smaller effects, more confidence or more power", () => {
    const base = sampleSize({ baselinePercent: 5, effectPercent: 20 });
    const smaller = sampleSize({ baselinePercent: 5, effectPercent: 10 });
    const stricter = sampleSize({ baselinePercent: 5, effectPercent: 20, confidence: 0.99 });
    const stronger = sampleSize({ baselinePercent: 5, effectPercent: 20, power: 0.9 });
    const n = (r: typeof base) => (r.ok ? r.value.perVariant : NaN);
    expect(n(smaller)).toBeGreaterThan(3.5 * n(base));
    expect(n(stricter)).toBeGreaterThan(n(base));
    expect(n(stronger)).toBeGreaterThan(n(base));
  });

  it("turns daily traffic into days and counts every version", () => {
    const r = sampleSize({ baselinePercent: 5, effectPercent: 20, variants: 3, dailyVisitors: 1000 });
    expect(r.ok && r.value.total).toBe(r.ok ? r.value.perVariant * 3 : 0);
    expect(r.ok && r.value.days).toBe(r.ok ? Math.ceil(r.value.total / 1000) : 0);
  });

  it("names what is wrong", () => {
    expect(sampleSize({ baselinePercent: 0, effectPercent: 10 })).toEqual({ ok: false, error: "baseline" });
    expect(sampleSize({ baselinePercent: 5, effectPercent: 0 })).toEqual({ ok: false, error: "effect" });
    expect(sampleSize({ baselinePercent: 60, effectPercent: 80 })).toEqual({ ok: false, error: "out_of_range" });
    expect(sampleSize({ baselinePercent: 5, effectPercent: 10, dailyVisitors: 0 })).toEqual({ ok: false, error: "daily" });
  });
});

describe("formatting", () => {
  it("writes percentages, counts and p-values the way people read them", () => {
    expect(formatPercent(0.03)).toBe("3%");
    expect(formatPercent(0.0345)).toBe("3.45%");
    expect(formatPercent(0.12345)).toBe("12.3%");
    expect(formatPercent(0.0045)).toBe("0.45%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatCount(12345)).toBe("12,345");
    expect(formatPValue(0.03551)).toBe("0.036");
    expect(formatPValue(0.0002)).toBe("< 0.001");
  });
});
