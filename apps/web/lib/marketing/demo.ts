/**
 * Sample numbers for the dashboard on the landing page. Seeded, so the server and the browser draw
 * the same chart (no hydration mismatch) and every visit looks the same. Labelled as sample data
 * on the page; nothing here is a real customer's traffic.
 */

export type HeroRange = "7d" | "30d" | "12m";

export const HERO_RANGES: readonly { key: HeroRange; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "12m", label: "12 months" },
];

export interface HeroPoint {
  /** "Dec 3" or "Mar". */
  label: string;
  visitors: number;
  pageviews: number;
}

export interface HeroTotals {
  visitors: number;
  pageviews: number;
  /** 0..1 */
  bounceRate: number;
  revenueCents: number;
}

/** A ranked row: `brand` names a bundled logo (lib/icons), `null` draws a globe. */
export interface HeroRow {
  label: string;
  visitors: number;
  brand: "google" | "chatgpt" | "x" | "github" | "hackernews" | "claude" | null;
}

export interface HeroData {
  range: HeroRange;
  points: HeroPoint[];
  totals: HeroTotals;
  previous: HeroTotals;
  pages: HeroRow[];
  sources: HeroRow[];
}

/** Last day shown. Fixed, not "today", so the server and the browser agree. */
const ANCHOR = Date.UTC(2026, 11, 7);
const DAY = 86_400_000;
const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });

/** mulberry32: small, fast, good enough for a pretty chart. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const WEEKDAY = [0.74, 1.04, 1.1, 1.08, 1.02, 0.94, 0.7]; // Sun..Sat

/** Daily visitors over `days` days ending at ANCHOR, growing gently with a weekly rhythm. */
function daily(days: number, seed: number): { at: number; visitors: number; pageviews: number }[] {
  const rand = rng(seed);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const at = ANCHOR - i * DAY;
    const growth = 1 + ((days - 1 - i) / Math.max(1, days - 1)) * 0.38;
    const v = Math.round(1650 * growth * WEEKDAY[new Date(at).getUTCDay()]! * (0.9 + rand() * 0.2));
    out.push({ at, visitors: v, pageviews: Math.round(v * (2.4 + rand() * 0.5)) });
  }
  return out;
}

const PAGE_SHARE: readonly [string, number][] = [
  ["/", 0.46],
  ["/pricing", 0.19],
  ["/docs/install", 0.14],
  ["/blog/cookieless-analytics", 0.09],
  ["/changelog", 0.05],
];
const SOURCE_SHARE: readonly [string, number, HeroRow["brand"]][] = [
  ["Google", 0.38, "google"],
  ["Direct / none", 0.22, null],
  ["ChatGPT", 0.13, "chatgpt"],
  ["Hacker News", 0.09, "hackernews"],
  ["X", 0.07, "x"],
  ["GitHub", 0.05, "github"],
];

function totals(points: { visitors: number; pageviews: number }[], bounceRate: number): HeroTotals {
  const visitors = points.reduce((s, p) => s + p.visitors, 0);
  const pageviews = points.reduce((s, p) => s + p.pageviews, 0);
  // About $0.29 of attributed revenue per visitor, rounded to whole dollars.
  return { visitors, pageviews, bounceRate, revenueCents: Math.round(visitors * 0.29) * 100 };
}

function rows(total: number): Pick<HeroData, "pages" | "sources"> {
  return {
    pages: PAGE_SHARE.map(([label, share]) => ({ label, visitors: Math.round(total * share), brand: null })),
    sources: SOURCE_SHARE.map(([label, share, brand]) => ({ label, visitors: Math.round(total * share), brand })),
  };
}

const SPAN: Record<HeroRange, number> = { "7d": 7, "30d": 30, "12m": 12 };

/** Whole months, the last one being the month before ANCHOR's, each the sum of its days. */
function monthly(months: number, seed: number): { at: number; visitors: number; pageviews: number }[] {
  const anchor = new Date(ANCHOR);
  const first = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - months, 1);
  const days = daily(Math.round((ANCHOR - first) / DAY) + 1, seed);
  const out: { at: number; visitors: number; pageviews: number }[] = [];
  for (let m = 0; m < months; m++) {
    const start = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - months + m, 1);
    const end = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - months + m + 1, 1);
    const inMonth = days.filter((d) => d.at >= start && d.at < end);
    out.push({ at: start, visitors: inMonth.reduce((s, d) => s + d.visitors, 0), pageviews: inMonth.reduce((s, d) => s + d.pageviews, 0) });
  }
  return out;
}

/** The sample dashboard for one range: this period and the one before it, for the change figures. */
export function heroData(range: HeroRange): HeroData {
  const span = SPAN[range];
  const all = range === "12m" ? monthly(span * 2, 2026_12) : daily(span * 2, 2026_1207 + span);
  const before = all.slice(0, span);
  const now = all.slice(span);
  const fmt = range === "12m" ? month : day;
  const points = now.map((d) => ({ label: fmt.format(new Date(d.at)), visitors: d.visitors, pageviews: d.pageviews }));
  const current = totals(now, 0.384);
  return { range, points, totals: current, previous: totals(before, 0.412), ...rows(current.visitors) };
}
