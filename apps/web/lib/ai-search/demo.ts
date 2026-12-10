import { demoPlace } from "../stats/demo";
import type { StoredEvent } from "../stats/memory";

const DAY = 86_400_000;

/** Visits an assistant sends per day at the start of the sample, and the pages its answers link to, by weight. */
const SENDERS: { host: string; perDay: number; pages: [string, number][] }[] = [
  { host: "chatgpt.com", perDay: 5, pages: [["/pricing", 5], ["/docs/install", 4], ["/blog/cookieless-analytics", 3], ["/", 2]] },
  { host: "www.perplexity.ai", perDay: 2.5, pages: [["/blog/cookieless-analytics", 4], ["/docs", 3], ["/blog/utm-guide", 2]] },
  { host: "claude.ai", perDay: 2, pages: [["/docs/install", 5], ["/docs", 3], ["/pricing", 1]] },
  { host: "gemini.google.com", perDay: 1.2, pages: [["/", 3], ["/pricing", 2]] },
  { host: "copilot.microsoft.com", perDay: 0.5, pages: [["/docs", 1]] },
];

/** Device, browser and OS that go together. */
const CLIENTS = [
  { device: "desktop", browser: "Chrome", os: "macOS" },
  { device: "desktop", browser: "Chrome", os: "Windows" },
  { device: "desktop", browser: "Safari", os: "macOS" },
  { device: "mobile", browser: "Safari", os: "iOS" },
  { device: "mobile", browser: "Chrome", os: "Android" },
];

/** Mulberry32, so the sample looks the same on every load. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(items: [string, number][], r: number): string {
  let x = r * items.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of items) if ((x -= w) < 0) return v;
  return items[items.length - 1]![0];
}

/**
 * About 90 days of visits from AI assistants for the sample data, growing about threefold over the period (AI
 * search is growing), each with a page view or two. Its own generator, so the rest of the sample stays the same.
 */
export function demoAiVisits(siteId: string, now: Date = new Date(), days = 90): StoredEvent[] {
  const rand = rng(4242);
  const out: StoredEvent[] = [];
  const end = now.getTime();
  const first = Math.floor(end / DAY) - days + 1;
  let n = 0;
  for (let d = 0; d < days; d++) {
    const growth = 1 + (2 * d) / days;
    for (const s of SENDERS) {
      const count = Math.round(s.perDay * growth * (0.5 + rand()));
      for (let v = 0; v < count; v++) {
        let t = (first + d) * DAY + Math.floor((5 + rand() * 18) * 3_600_000);
        const visitor = `ai${d}-${s.host}-${v}`;
        const views = 1 + Math.floor(rand() * 2.4);
        const client = CLIENTS[Math.floor(rand() * CLIENTS.length)]!;
        for (let p = 0; p < views && t < end; p++) {
          // Same draw order as before: page first, then country.
          const path = p === 0 ? pick(s.pages, rand()) : pick([["/pricing", 3], ["/signup", 2], ["/docs", 1]], rand());
          const country = pick([["US", 5], ["GB", 2], ["DE", 2], ["IN", 2], ["CA", 1]], rand());
          out.push({
            event_id: `00000000-0000-4000-d000-${(++n).toString(16).padStart(12, "0")}`,
            site_id: siteId,
            ts: new Date(t).toISOString(),
            type: "pageview",
            name: "page_view",
            host: "example.com",
            path,
            referrer: p === 0 ? s.host : "example.com",
            utm: {},
            country,
            ...demoPlace(country, visitor),
            ...client,
            visitor_id: visitor,
            props: "{}",
          });
          t += 30_000 + Math.floor(rand() * 200_000);
        }
      }
    }
  }
  return out;
}
