import { percentChange } from "../format";

/** Which results a figure covers: all of Google Search, or only its AI answers (AI Overviews and AI Mode). */
export type ScopeKey = "all" | "ai";

export function scopeTitle(scope: ScopeKey): string {
  return scope === "all" ? "Google Search" : "AI answers";
}

/** 3.24 -> "3.2"; null -> "–". One decimal, as Search Console shows it. */
export function formatPosition(position: number | null): string {
  return position === null ? "–" : position.toFixed(1);
}

export function rateChange(current: number | null, previous: number | null): number | null {
  return current === null || previous === null ? null : percentChange(current, previous);
}

/** "https://example.com/blog/x?y" -> "/blog/x?y"; the home page reads "/". Anything else stays as it is. */
export function pagePath(url: string): string {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}` || "/";
  } catch {
    return url;
  }
}

/** "Dec 8": a Google day (YYYY-MM-DD) in words. */
export function dayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export interface AiComparison {
  /** Google Search without its AI answers. */
  regular: { impressions: number; clicks: number; ctr: number | null };
  /** One plain sentence about AI answers in the period. */
  sentence: string;
}

const times = (n: number) => (n === 1 ? "once" : `${n.toLocaleString("en-US")} times`);

/**
 * AI answers set against the rest of Google: Google's overall figures include AI answers, so regular results are the
 * difference. (Google counts both per site, so they subtract cleanly; rounding can leave a few clicks either way.)
 */
export function aiComparison(report: { all: { totals: { impressions: number; clicks: number } }; ai: { totals: { impressions: number; clicks: number; ctr: number | null } } | null }): AiComparison {
  const all = report.all.totals;
  const ai = report.ai?.totals ?? { impressions: 0, clicks: 0, ctr: null };
  const impressions = Math.max(0, all.impressions - ai.impressions);
  const clicks = Math.max(0, all.clicks - ai.clicks);
  const regular = { impressions, clicks, ctr: impressions > 0 ? clicks / impressions : null };
  let sentence: string;
  if (ai.impressions === 0) sentence = "Google did not show your site in an AI answer in this period.";
  else {
    const shown = `Google showed your site in AI answers ${times(ai.impressions)}`;
    if (ai.ctr === null || regular.ctr === null || ai.clicks === 0) sentence = `${shown}, and nobody clicked through from them.`;
    else if (regular.ctr > ai.ctr * 1.1) sentence = `${shown}. People clicked them ${(regular.ctr / ai.ctr).toFixed(1)}× less often than your regular results.`;
    else if (ai.ctr > regular.ctr * 1.1) sentence = `${shown}. People clicked them ${(ai.ctr / regular.ctr).toFixed(1)}× more often than your regular results.`;
    else sentence = `${shown}. People clicked them about as often as your regular results.`;
  }
  return { regular, sentence };
}
