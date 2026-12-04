import type { LiveStoredEvent } from "./memory";
import { HISTORY_MINUTES } from "./types";

const MINUTE = 60_000;

const PAGES = ["/", "/pricing", "/blog/cookieless-analytics", "/docs", "/docs/install", "/blog/utm-guide", "/signup", "/changelog"];
const REFERRERS = ["", "", "www.google.com", "www.google.com", "news.ycombinator.com", "x.com", "github.com", "chatgpt.com"];
const COUNTRIES = ["US", "US", "DE", "GB", "IN", "FR", "CA", "NL", "BR", "JP"];
const DEVICES: [device: string, browser: string][] = [
  ["desktop", "Chrome"],
  ["desktop", "Chrome"],
  ["desktop", "Safari"],
  ["desktop", "Firefox"],
  ["mobile", "Safari"],
  ["mobile", "Chrome"],
  ["tablet", "Safari"],
];
const EVENTS: [name: string, afterPath: string][] = [
  ["signup_completed", "/signup"],
  ["outbound_click", "/docs/install"],
  ["copy_snippet", "/docs/install"],
];

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = <T>(items: readonly T[], r: number): T => items[Math.floor(r * items.length) % items.length]!;

/**
 * Plausible live traffic for demo mode. Visitors arriving in a given minute are generated from a
 * seed of (site, minute), so the same visitor keeps the same pages across polls and new visitors
 * appear as time moves on. Events later than `now` are dropped.
 */
export function demoLiveEvents(siteId: string, now: Date): LiveStoredEvent[] {
  const end = now.getTime();
  const lastMinute = Math.floor(end / MINUTE);
  const out: LiveStoredEvent[] = [];
  // Start a few minutes early so the window opens with visitors already mid-visit.
  for (let m = lastMinute - HISTORY_MINUTES - 5; m <= lastMinute; m++) {
    const rand = rng(hash(`${siteId}:${m}`));
    const arrivals = Math.floor(rand() * 4) + (rand() < 0.5 ? 1 : 0);
    for (let v = 0; v < arrivals; v++) {
      const visitor = hash(`${siteId}:${m}:${v}`).toString(16).padStart(8, "0") + "c0ffee";
      const [device, browser] = pick(DEVICES, rand());
      const country = pick(COUNTRIES, rand());
      const referrer = pick(REFERRERS, rand());
      const views = 1 + Math.floor(rand() * rand() * 5);
      let t = m * MINUTE + Math.floor(rand() * MINUTE);
      let path = pick(PAGES, rand());
      for (let p = 0; p < views; p++) {
        if (t > end) break;
        const base = { site_id: siteId, host: "example.com", country, device, browser, visitor_id: visitor };
        out.push({ ...base, event_id: `${visitor}-${p}`, ts: new Date(t).toISOString(), type: "pageview", name: "page_view", path, referrer: p === 0 ? referrer : "example.com" });
        const ev = EVENTS.find(([, after]) => after === path);
        if (ev && rand() < 0.4 && t + 4_000 <= end) {
          out.push({ ...base, event_id: `${visitor}-${p}e`, ts: new Date(t + 4_000).toISOString(), type: "event", name: ev[0], path, referrer: "example.com" });
        }
        t += 15_000 + Math.floor(rand() * 100_000);
        path = pick(PAGES, rand());
      }
    }
  }
  return out;
}
