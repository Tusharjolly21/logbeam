import { abTest } from "../tools/stats";

/**
 * The tests behind "this is too big a difference to be chance". A tip that compares two groups only shows when the
 * difference passes one of these at 99% confidence, after a Bonferroni correction for how many groups were tried, so
 * checking eight landing pages does not give eight chances to find a fluke.
 */

/** Confidence every comparison has to reach, before the correction for several tries. */
export const CONFIDENCE = 0.99;

/** The p-value one of `tries` comparisons has to beat (Bonferroni). */
export function threshold(tries: number): number {
  return (1 - CONFIDENCE) / Math.max(1, tries);
}

/** A count of something (bounces) out of a total (sessions). */
export interface Proportion {
  hits: number;
  total: number;
}

/**
 * Whether `group`'s rate is higher than `rest`'s by more than chance, with the pooled two-proportion z-test (the
 * standard A/B test). Never true when either side has fewer than 5 hits or 5 misses, where the test is unreliable.
 */
export function higherThan(group: Proportion, rest: Proportion, tries: number): boolean {
  const r = abTest({ visitors: rest.total, conversions: rest.hits }, { visitors: group.total, conversions: group.hits }, CONFIDENCE);
  if (!r.ok) return false;
  return !r.value.smallSample && r.value.z > 0 && r.value.pValue < threshold(tries);
}

/** ln Γ(x) for x > 0 (Lanczos, g = 7, n = 9): about 15 correct digits, so binomial tails come out exact enough. */
function logGamma(x: number): number {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const y = x - 1;
  let a = c[0]!;
  const t = y + 7.5;
  for (let i = 1; i < 9; i++) a += c[i]! / (y + i);
  return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(a);
}

/** P(X = k) for X ~ Binomial(n, p). */
function binomialPmf(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  return Math.exp(logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

/**
 * The exact one-sided binomial tail: the chance of `k` or more (side "above") or `k` or fewer (side "below") hits out
 * of `n` when each hit happens with chance `p`. Exact rather than the normal approximation, which is poor for the
 * small counts a young site has (20 buyers, a source with 5% of visits).
 */
export function binomialTail(k: number, n: number, p: number, side: "above" | "below"): number {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n < 0 || k < 0 || k > n) throw new RangeError("need whole 0 <= k <= n");
  let sum = 0;
  if (side === "above") for (let i = k; i <= n; i++) sum += binomialPmf(i, n, p);
  else for (let i = 0; i <= k; i++) sum += binomialPmf(i, n, p);
  return Math.min(1, sum);
}

/**
 * Whether `hits` of `total` is more (or fewer) than a share `expected` of them would give by chance: is this source's
 * share of buyers out of line with its share of visits? Two-sided at CONFIDENCE (each side gets half), corrected for
 * `tries`.
 */
export function shareStandsOut(hits: number, total: number, expected: number, side: "above" | "below", tries: number): boolean {
  if (total <= 0 || !(expected > 0 && expected < 1)) return false;
  return binomialTail(hits, total, expected, side) < threshold(tries) / 2;
}
