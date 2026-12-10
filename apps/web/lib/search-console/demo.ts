import { addDaysTo, AI_DATA_SINCE } from "./report";
import type { SearchAnalytics, SearchQuery, SearchRow } from "./types";

/**
 * Sample Search Console numbers for the public demo (example.com, a privacy-friendly analytics product): the same
 * question always gets the same answer, days follow a weekly rhythm and a slow climb, and AI answers take a growing
 * share of impressions while sending fewer clicks, as Google's own data shows for most sites since mid-2026.
 */

/** A stable 0..1 number for a text. */
function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100_000) / 100_000;
}

const WEEKDAY = [0.72, 1.05, 1.1, 1.08, 1.02, 0.9, 0.66]; // Sunday first

/** [query, share of clicks, click rate, position] */
const QUERIES: [string, number, number, number][] = [
  ["cookieless analytics", 0.14, 0.071, 2.4],
  ["google analytics alternative", 0.11, 0.032, 5.8],
  ["privacy friendly analytics", 0.085, 0.054, 3.1],
  ["ga4 alternative", 0.07, 0.029, 6.9],
  ["utm builder", 0.06, 0.041, 4.2],
  ["example analytics", 0.055, 0.42, 1.0],
  ["simple web analytics", 0.045, 0.026, 7.4],
  ["gdpr compliant analytics", 0.04, 0.038, 4.9],
  ["website analytics without cookies", 0.035, 0.061, 2.9],
  ["how to track utm parameters", 0.03, 0.022, 8.3],
  ["lightweight analytics script", 0.026, 0.047, 3.6],
  ["open source web analytics", 0.024, 0.014, 11.2],
  ["ai traffic analytics", 0.022, 0.035, 5.1],
  ["track chatgpt referrals", 0.02, 0.052, 3.3],
  ["analytics for next.js", 0.018, 0.031, 6.2],
  ["conversion funnel tool", 0.016, 0.012, 13.8],
  ["real time visitor counter", 0.014, 0.019, 9.6],
  ["web vitals monitoring", 0.012, 0.016, 10.4],
  ["revenue attribution saas", 0.011, 0.024, 7.7],
  ["ga4 too complicated", 0.01, 0.045, 3.9],
  ["cookie banner free analytics", 0.009, 0.058, 2.6],
  ["matomo vs ga4", 0.008, 0.011, 14.9],
  ["bounce rate meaning", 0.007, 0.006, 18.3],
  ["self serve analytics dashboard", 0.006, 0.013, 12.5],
];

/** [path, share of clicks, click rate, position, share of AI impressions] */
const PAGES: [string, number, number, number, number][] = [
  ["/blog/cookieless-analytics", 0.24, 0.058, 3.2, 0.31],
  ["/", 0.19, 0.11, 2.1, 0.09],
  ["/blog/ga4-alternative", 0.16, 0.031, 6.1, 0.22],
  ["/blog/utm-guide", 0.13, 0.036, 5.4, 0.18],
  ["/pricing", 0.08, 0.072, 3.8, 0.04],
  ["/docs/install", 0.07, 0.044, 4.6, 0.08],
  ["/docs", 0.05, 0.028, 7.3, 0.05],
  ["/changelog", 0.03, 0.019, 9.9, 0.015],
  ["/about", 0.025, 0.033, 6.6, 0.02],
  ["/signup", 0.025, 0.09, 4.1, 0.015],
];

/** [alpha-3, share] */
const COUNTRIES: [string, number][] = [
  ["usa", 0.31], ["ind", 0.14], ["deu", 0.09], ["gbr", 0.08], ["fra", 0.05], ["can", 0.045], ["nld", 0.035], ["bra", 0.03],
  ["esp", 0.025], ["aus", 0.025], ["pol", 0.02], ["swe", 0.018], ["ita", 0.017], ["jpn", 0.015], ["che", 0.012], ["zzz", 0.004],
];

const DEVICES: [string, number, number][] = [
  ["DESKTOP", 0.68, 4.9],
  ["MOBILE", 0.3, 6.3],
  ["TABLET", 0.02, 7.1],
];

/** Days since the demo's search history started. */
const day0 = Date.parse("2025-08-01T00:00:00Z");

function dayFigures(day: string): { clicks: number; impressions: number; aiImpressions: number; aiClicks: number } {
  const ms = Date.parse(`${day}T00:00:00Z`);
  const age = Math.max(0, (ms - day0) / 86_400_000);
  const base = 70 + age * 0.33;
  const clicks = Math.round(base * WEEKDAY[new Date(ms).getUTCDay()]! * (0.88 + unit(`c${day}`) * 0.24));
  const impressions = Math.round(clicks * (31 + unit(`i${day}`) * 9));
  // AI answers: from May 18, 2026, a share of impressions growing from about 16% to 34% over the months after.
  const aiAge = (ms - Date.parse(`${AI_DATA_SINCE}T00:00:00Z`)) / 86_400_000;
  const share = aiAge < 0 ? 0 : Math.min(0.34, 0.16 + aiAge * 0.0009) * (0.9 + unit(`a${day}`) * 0.2);
  const aiImpressions = Math.round(impressions * share);
  const aiClicks = Math.round(aiImpressions * (0.0085 + unit(`k${day}`) * 0.004));
  return { clicks, impressions, aiImpressions, aiClicks };
}

/** Google's lag: today is not in yet, and the two days before it are still being filled in. */
function lastDay(today: string): string {
  return addDaysTo(today, -1);
}

export function demoSearchAnalytics(now: () => Date = () => new Date()): SearchAnalytics {
  return {
    async query(q: SearchQuery) {
      const today = now().toISOString().slice(0, 10);
      const end = q.endDate < lastDay(today) ? q.endDate : lastDay(today);
      const ai = q.scope === "generativeAi";
      const days: string[] = [];
      for (let d = ai && q.startDate < AI_DATA_SINCE ? AI_DATA_SINCE : q.startDate; d <= end; d = addDaysTo(d, 1)) days.push(d);
      const figures = days.map((d) => ({ day: d, ...dayFigures(d) }));
      const clicks = figures.reduce((s, f) => s + (ai ? f.aiClicks : f.clicks), 0);
      const impressions = figures.reduce((s, f) => s + (ai ? f.aiImpressions : f.impressions), 0);
      const incomplete = addDaysTo(today, -2);
      const result = (rows: SearchRow[]) => ({ rows: rows.filter((r) => r.impressions > 0).slice(0, q.rowLimit ?? 1000), firstIncompleteDate: incomplete <= q.endDate ? incomplete : null });
      const dim = q.dimensions[0];
      const spread = (key: string, share: number, ctr: number, position: number): SearchRow => {
        const wobble = 0.85 + unit(`${key}${q.startDate}${q.endDate}`) * 0.3;
        const c = Math.round(clicks * share * wobble);
        const imp = ai ? Math.round(impressions * share * wobble) : Math.max(c, Math.round(c / ctr));
        return { keys: [key], clicks: ai ? Math.round(imp * 0.01 * wobble) : c, impressions: imp, ...(ai ? {} : { position: Math.max(1, position * (0.92 + unit(`p${key}${q.endDate}`) * 0.16)) }) };
      };

      if (dim === "date") return result(figures.map((f) => ({ keys: [f.day], clicks: ai ? f.aiClicks : f.clicks, impressions: ai ? f.aiImpressions : f.impressions, ...(ai ? {} : { position: 5.6 + unit(`pos${f.day}`) * 0.8 }) })));
      // Google does not group AI answers by search.
      if (dim === "query") return ai ? Promise.reject(new Error("Request for scope GENERATIVE_AI cannot be grouped by QUERY")) : result(QUERIES.map(([k, s, ctr, pos]) => spread(k, s, ctr, pos)));
      if (dim === "page") return result(PAGES.map(([path, s, ctr, pos, aiS]) => spread(`https://example.com${path}`, ai ? aiS : s, ctr, pos)).sort((a, b) => b.clicks - a.clicks));
      if (dim === "country") return result(COUNTRIES.map(([k, s]) => spread(k, s, 0.034, 5.9)));
      if (dim === "device") return result(DEVICES.map(([k, s, pos]) => spread(k, s, 0.034, pos)));
      return result([{ keys: [], clicks, impressions }]);
    },
  };
}
