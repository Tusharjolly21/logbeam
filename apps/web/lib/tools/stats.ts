/**
 * The arithmetic behind the free calculators: conversion rates with a confidence range, the two-proportion
 * z-test an A/B test needs, and the sample size to plan one. Pure functions, no DOM, so the pages and the
 * tests share exactly the same numbers.
 */

/** Standard normal cumulative distribution, Φ(z) = erfc(-z / √2) / 2. Relative error under 1.2e-7, plenty for a p-value. */
export function normalCdf(z: number): number {
  if (!Number.isFinite(z)) return z > 0 ? 1 : 0;
  return 0.5 * erfc(-z / Math.SQRT2);
}

/** Complementary error function (Numerical Recipes `erfcc`, fractional error under 1.2e-7 everywhere). */
function erfc(x: number): number {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    );
  return x >= 0 ? r : 2 - r;
}

/** Inverse of Φ: the z with Φ(z) = p. Peter Acklam's rational approximation, relative error < 1.2e-9. */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError("p must be between 0 and 1");
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239] as const;
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572] as const;
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783] as const;
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416] as const;
  const low = 0.02425;
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - low) return -normalQuantile(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** The confidence levels the calculators offer, as fractions. */
export const CONFIDENCE_LEVELS = [0.9, 0.95, 0.99] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

/** The statistical power choices for planning a test. */
export const POWER_LEVELS = [0.8, 0.9] as const;
export type PowerLevel = (typeof POWER_LEVELS)[number];

/** The two-sided critical z for a confidence level: 1.96 for 95%. */
export function criticalZ(confidence: number): number {
  return normalQuantile(1 - (1 - confidence) / 2);
}

/* ------------------------------------------------------------------ parsing */

/**
 * A whole count typed by a person: "12,000", "12 000" and "12000" are all 12000. Empty, negative, fractional
 * or non-numeric text gives null, so the page can say what is wrong instead of computing with NaN.
 */
export function parseCount(text: string): number | null {
  const clean = text.trim().replace(/[\s,_]/g, "");
  if (!/^\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isSafeInteger(n) ? n : null;
}

/** A percentage typed by a person, "5", "5%" or "2.5", as a number of percent. Null unless it is above 0 and below 100. */
export function parsePercent(text: string): number | null {
  const clean = text.trim().replace(/%$/, "").trim();
  if (!/^\d*\.?\d+$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 && n < 100 ? n : null;
}

/* ------------------------------------------------------------------ conversion rate */

export type RateError = "visitors" | "conversions" | "too_many";

export interface RateResult {
  /** Share of visitors who completed the action, 0..1. */
  rate: number;
  /** The Wilson score range the true rate probably sits in, at `confidence`. */
  low: number;
  high: number;
  confidence: number;
}

/**
 * Conversion rate with a Wilson score interval. The Wilson range stays inside 0..100% and behaves for small
 * counts, where the textbook "rate ± 1.96 × standard error" can go below zero.
 */
export function conversionRate(visitors: number, conversions: number, confidence: number = 0.95): { ok: true; value: RateResult } | { ok: false; error: RateError } {
  if (!Number.isSafeInteger(visitors) || visitors <= 0) return { ok: false, error: "visitors" };
  if (!Number.isSafeInteger(conversions) || conversions < 0) return { ok: false, error: "conversions" };
  if (conversions > visitors) return { ok: false, error: "too_many" };
  const p = conversions / visitors;
  const z = criticalZ(confidence);
  const z2n = (z * z) / visitors;
  const centre = (p + z2n / 2) / (1 + z2n);
  const half = (z * Math.sqrt((p * (1 - p)) / visitors + (z * z) / (4 * visitors * visitors))) / (1 + z2n);
  return { ok: true, value: { rate: p, low: Math.max(0, centre - half), high: Math.min(1, centre + half), confidence } };
}

/** How many more completions `visitors` would need for the rate to reach `targetPercent`. 0 when it already has. */
export function completionsForTarget(visitors: number, conversions: number, targetPercent: number): number {
  return Math.max(0, Math.ceil((visitors * targetPercent) / 100 - 1e-9) - conversions);
}

/* ------------------------------------------------------------------ A/B test */

export interface Variant {
  visitors: number;
  conversions: number;
}

export type AbError = "a_visitors" | "a_conversions" | "a_too_many" | "b_visitors" | "b_conversions" | "b_too_many" | "no_variation";

export interface AbResult {
  rateA: number;
  rateB: number;
  /** B's rate relative to A's: 0.12 is "12% higher". Null when A converted nobody, so there is nothing to divide by. */
  uplift: number | null;
  /** The pooled two-proportion z score; positive when B is ahead. */
  z: number;
  /** Two-sided p-value: the chance of a gap at least this big if the two versions were really the same. */
  pValue: number;
  /** True when pValue < 1 - confidence. */
  significant: boolean;
  confidence: number;
  /** Range for B minus A in rate points (0.004 = 0.4 points), at `confidence`, unpooled standard error. */
  diffLow: number;
  diffHigh: number;
  /** True when a version has fewer than 5 completions or 5 non-completions: the normal approximation is shaky there. */
  smallSample: boolean;
}

function checkVariant(v: Variant, side: "a" | "b"): AbError | null {
  if (!Number.isSafeInteger(v.visitors) || v.visitors <= 0) return `${side}_visitors`;
  if (!Number.isSafeInteger(v.conversions) || v.conversions < 0) return `${side}_conversions`;
  if (v.conversions > v.visitors) return `${side}_too_many`;
  return null;
}

/**
 * The two-sided, pooled two-proportion z-test: the standard significance test for "did version B convert
 * better than A". Every input error is returned at once so the form can mark each field.
 */
export function abTest(a: Variant, b: Variant, confidence: number = 0.95): { ok: true; value: AbResult } | { ok: false; errors: AbError[] } {
  const errors = [checkVariant(a, "a"), checkVariant(b, "b")].filter((e): e is AbError => e !== null);
  if (errors.length) return { ok: false, errors };
  const rateA = a.conversions / a.visitors;
  const rateB = b.conversions / b.visitors;
  const pooled = (a.conversions + b.conversions) / (a.visitors + b.visitors);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / a.visitors + 1 / b.visitors));
  // Nobody converted, or everybody did: both rates are equal and there is no spread to test against.
  if (se === 0) return { ok: false, errors: ["no_variation"] };
  const z = (rateB - rateA) / se;
  const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(z))));
  const seDiff = Math.sqrt((rateA * (1 - rateA)) / a.visitors + (rateB * (1 - rateB)) / b.visitors);
  const zc = criticalZ(confidence);
  const small = (v: Variant) => v.conversions < 5 || v.visitors - v.conversions < 5;
  return {
    ok: true,
    value: {
      rateA,
      rateB,
      uplift: rateA > 0 ? rateB / rateA - 1 : null,
      z,
      pValue,
      significant: pValue < 1 - confidence,
      confidence,
      diffLow: rateB - rateA - zc * seDiff,
      diffHigh: rateB - rateA + zc * seDiff,
      smallSample: small(a) || small(b),
    },
  };
}

/* ------------------------------------------------------------------ sample size */

export type SampleError = "baseline" | "effect" | "out_of_range" | "daily";

export interface SamplePlan {
  /** Visitors each version needs. */
  perVariant: number;
  /** Visitors across all versions. */
  total: number;
  /** The rate B would need to show the effect, 0..1. */
  targetRate: number;
  /** Days at the given daily traffic, or null when none was given. */
  days: number | null;
}

/**
 * Visitors per version for a two-sided two-proportion test (the Fleiss formula without continuity correction,
 * the one most online calculators use): baseline and minimum effect in percent, the effect relative to the
 * baseline (10 = a 10% lift, so 5% to 5.5%).
 */
export function sampleSize(input: {
  baselinePercent: number;
  effectPercent: number;
  confidence?: number;
  power?: number;
  variants?: number;
  dailyVisitors?: number | null;
}): { ok: true; value: SamplePlan } | { ok: false; error: SampleError } {
  const { baselinePercent, effectPercent, confidence = 0.95, power = 0.8, variants = 2, dailyVisitors = null } = input;
  if (!(baselinePercent > 0 && baselinePercent < 100)) return { ok: false, error: "baseline" };
  if (!(effectPercent > 0)) return { ok: false, error: "effect" };
  if (dailyVisitors !== null && !(Number.isSafeInteger(dailyVisitors) && dailyVisitors > 0)) return { ok: false, error: "daily" };
  const p1 = baselinePercent / 100;
  const p2 = p1 * (1 + effectPercent / 100);
  if (p2 >= 1) return { ok: false, error: "out_of_range" };
  const mean = (p1 + p2) / 2;
  const za = criticalZ(confidence);
  const zb = normalQuantile(power);
  const n = (za * Math.sqrt(2 * mean * (1 - mean)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (p2 - p1) ** 2;
  const perVariant = Math.ceil(n);
  const total = perVariant * variants;
  return { ok: true, value: { perVariant, total, targetRate: p2, days: dailyVisitors ? Math.ceil(total / dailyVisitors) : null } };
}

/* ------------------------------------------------------------------ words */

/** A share as a percent with sensible digits: "3.2%", "0.45%", "100%". */
export function formatPercent(share: number, digits?: number): string {
  const pct = share * 100;
  const d = digits ?? (Math.abs(pct) >= 10 ? 1 : Math.abs(pct) >= 1 ? 2 : 3);
  return `${Number(pct.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d })}%`;
}

/** A whole number with thousands separators. */
export function formatCount(n: number): string {
  return n.toLocaleString("en-US");
}

/** A p-value the way people read it: "< 0.001" below a thousandth, else three digits. */
export function formatPValue(p: number): string {
  return p < 0.001 ? "< 0.001" : p.toFixed(3);
}
