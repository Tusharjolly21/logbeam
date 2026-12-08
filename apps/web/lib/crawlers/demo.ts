import type { CrawlerEvent } from "./memory";
import type { Purpose } from "./types";

const DAY = 86_400_000;

/** A few crawlers with how often they come, per day, on the demo site. Names are the public product tokens. */
const CRAWLERS: { provider: string; crawler: string; purpose: Purpose; perDay: number }[] = [
  { provider: "OpenAI", crawler: "GPTBot", purpose: "training", perDay: 14 },
  { provider: "OpenAI", crawler: "OAI-SearchBot", purpose: "indexing", perDay: 9 },
  { provider: "OpenAI", crawler: "ChatGPT-User", purpose: "fetch", perDay: 70 },
  { provider: "Anthropic", crawler: "ClaudeBot", purpose: "training", perDay: 12 },
  { provider: "Anthropic", crawler: "Claude-SearchBot", purpose: "indexing", perDay: 6 },
  { provider: "Anthropic", crawler: "Claude-User", purpose: "fetch", perDay: 38 },
  { provider: "Perplexity", crawler: "PerplexityBot", purpose: "indexing", perDay: 8 },
  { provider: "Perplexity", crawler: "Perplexity-User", purpose: "fetch", perDay: 30 },
  { provider: "Meta", crawler: "Meta-ExternalAgent", purpose: "general", perDay: 10 },
  { provider: "Amazon", crawler: "Amazonbot", purpose: "general", perDay: 9 },
  { provider: "Apple", crawler: "Applebot", purpose: "general", perDay: 6 },
  { provider: "Common Crawl", crawler: "CCBot", purpose: "general", perDay: 4 },
];

const PAGES = ["/", "/pricing", "/docs", "/docs/install", "/blog/cookieless-analytics", "/changelog"];

/** Small deterministic generator (mulberry32) so the demo looks the same on every load. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 90 days of crawler requests ending at `now`, for the sample-data mode. */
export function demoCrawlerEvents(siteId: string, now: Date = new Date(), days = 90): CrawlerEvent[] {
  const rand = rng(20261207);
  const start = Math.floor(now.getTime() / DAY) * DAY - (days - 1) * DAY;
  const out: CrawlerEvent[] = [];
  let n = 0;
  for (let d = 0; d < days; d++) {
    for (const c of CRAWLERS) {
      const count = Math.round(c.perDay * (0.6 + rand() * 0.8));
      for (let i = 0; i < count; i++) {
        const ts = start + d * DAY + Math.floor(rand() * DAY);
        if (ts >= now.getTime()) continue;
        const path = PAGES[Math.floor(rand() * PAGES.length)]!;
        out.push({ eventId: `demo-${n++}`, siteId, ts: new Date(ts).toISOString(), host: "example.com", path, provider: c.provider, crawler: c.crawler, purpose: c.purpose });
      }
    }
  }
  return out;
}
