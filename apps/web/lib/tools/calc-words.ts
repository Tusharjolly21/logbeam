import type { AbError, AbResult, RateError, SampleError } from "./stats";
import { formatPercent, formatPValue } from "./stats";

/** What to say for each input error, as full sentences. */
export function rateErrorText(e: RateError): string {
  switch (e) {
    case "visitors":
      return "Enter how many visitors, a whole number above 0.";
    case "conversions":
      return "Enter how many completed it, a whole number.";
    case "too_many":
      return "Can't be more than the visitors: count people, not actions.";
  }
}

export function abErrorText(e: AbError): string {
  switch (e) {
    case "a_visitors":
    case "b_visitors":
      return "Enter the visitors, a whole number above 0.";
    case "a_conversions":
    case "b_conversions":
      return "Enter the conversions, a whole number.";
    case "a_too_many":
    case "b_too_many":
      return "Can't be more than the visitors: count people, not clicks.";
    case "no_variation":
      return "Both versions have the same 0% or 100% rate, so there is nothing to compare yet.";
  }
}

export function sampleErrorText(e: SampleError): string {
  switch (e) {
    case "baseline":
      return "Enter your current rate, above 0% and below 100%.";
    case "effect":
      return "Enter the smallest lift worth finding, above 0%.";
    case "out_of_range":
      return "That lift would take the rate past 100%. Try a smaller one.";
    case "daily":
      return "Enter daily visitors as a whole number above 0, or leave it empty.";
  }
}

export type Verdict = { tone: "win" | "loss" | "unsure"; headline: string; detail: string };

/** The A/B result in plain words: who won, or why it can't be called yet. */
export function abVerdict(r: AbResult): Verdict {
  const level = `${Math.round(r.confidence * 100)}%`;
  const p = formatPValue(r.pValue);
  if (!r.significant) {
    return {
      tone: "unsure",
      headline: "Not significant yet",
      detail: `A gap this size could be chance (p = ${p}, needs under ${(1 - r.confidence).toFixed(2)} for ${level} confidence). Keep the test running to the sample size you planned.`,
    };
  }
  const ahead = r.rateB > r.rateA;
  const lift = r.uplift === null ? `${formatPercent(r.rateB)} against 0% for A` : `${formatPercent(Math.abs(r.uplift), 1)} ${ahead ? "higher" : "lower"} than A's`;
  return {
    tone: ahead ? "win" : "loss",
    headline: ahead ? "B is the winner" : "A is the winner",
    detail: `B's rate is ${lift}, and that is unlikely to be chance (p = ${p}, ${level} confidence).`,
  };
}

/** How long to really run a test that needs `days`: whole weeks, so every weekday is in it equally. */
export function runAdvice(days: number): string {
  const weeks = Math.max(1, Math.ceil(days / 7));
  return weeks === 1 ? "Run it for one full week." : `Run it for ${weeks} full weeks.`;
}
