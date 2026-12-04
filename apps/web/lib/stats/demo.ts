import type { StoredEvent } from "./memory";

/** Small deterministic PRNG so demo data is stable across reloads. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const PAGES = ["/", "/pricing", "/blog/cookieless-analytics", "/docs", "/docs/install", "/blog/utm-guide", "/signup", "/about", "/changelog", "/blog/ga4-alternative"];
const PAGE_WEIGHTS = [30, 14, 10, 9, 7, 6, 6, 3, 3, 2];
const REFERRERS = ["", "www.google.com", "news.ycombinator.com", "x.com", "www.reddit.com", "github.com", "duckduckgo.com", "www.linkedin.com", "chatgpt.com"];
const REF_WEIGHTS = [34, 30, 9, 7, 6, 5, 4, 3, 2];

function pick<T>(items: T[], weights: number[], r: number): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = r * total;
  for (let i = 0; i < items.length; i++) {
    x -= weights[i]!;
    if (x < 0) return items[i]!;
  }
  return items[items.length - 1]!;
}

/** About 90 days of plausible pageviews for one site, ending at `now`. */
export function demoEvents(siteId: string, now: Date = new Date(), days = 90): StoredEvent[] {
  const rand = rng(42);
  const out: StoredEvent[] = [];
  const end = now.getTime();
  const dayMs = 86_400_000;
  const firstDay = Math.floor(end / dayMs) - days + 1;
  let n = 0;
  for (let d = 0; d < days; d++) {
    const dayStart = (firstDay + d) * dayMs;
    const weekday = new Date(dayStart).getUTCDay();
    const growth = 1 + d / days;
    const visitors = Math.round((weekday === 0 || weekday === 6 ? 70 : 120) * growth * (0.8 + rand() * 0.4));
    for (let v = 0; v < visitors; v++) {
      const visitor = `v${d}-${v}`;
      const referrer = pick(REFERRERS, REF_WEIGHTS, rand());
      // Traffic peaks in the afternoon UTC.
      let t = dayStart + Math.floor((6 + rand() * 16) * 3_600_000);
      const views = 1 + Math.floor(rand() * rand() * 5);
      for (let p = 0; p < views && t < end; p++) {
        n++;
        out.push({
          event_id: `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`,
          site_id: siteId,
          ts: new Date(t).toISOString(),
          type: "pageview",
          host: "example.com",
          path: pick(PAGES, PAGE_WEIGHTS, rand()),
          referrer: p === 0 ? referrer : "example.com",
          visitor_id: visitor,
        });
        t += Math.floor(rand() * 240_000);
      }
    }
  }
  return out;
}
