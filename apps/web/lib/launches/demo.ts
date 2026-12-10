import { demoPlace } from "../stats/demo";
import type { StoredEvent } from "../stats/memory";
import type { LaunchStore, NewLaunch } from "./types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Product Hunt days start at midnight Pacific time: 08:00 UTC for the sample. */
const PH_START_UTC_HOUR = 8;

/** The start of the Product Hunt launch running "today" in the sample: the latest 08:00 UTC at or before now. */
export function demoProductHuntStart(now: Date): Date {
  const t = Math.floor(now.getTime() / DAY) * DAY + PH_START_UTC_HOUR * HOUR;
  return new Date(t <= now.getTime() ? t : t - DAY);
}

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

const CLIENTS = [
  { device: "desktop", browser: "Chrome", os: "macOS" },
  { device: "desktop", browser: "Chrome", os: "Windows" },
  { device: "desktop", browser: "Safari", os: "macOS" },
  { device: "desktop", browser: "Arc", os: "macOS" },
  { device: "mobile", browser: "Safari", os: "iOS" },
  { device: "mobile", browser: "Chrome", os: "Android" },
];

/** Visitors per hour into the launch day: a morning climb in Pacific time, a long afternoon, a tail at night. */
export function productHuntCurve(hour: number): number {
  return 14 + 70 * Math.exp(-(((hour - 9) / 4.5) ** 2)) + 18 * Math.exp(-(((hour - 15) / 3) ** 2));
}

/**
 * A Product Hunt launch for the sample data, live right now: it began at the latest 08:00 UTC and its visitors keep
 * arriving up to `now`. Most land on the home page from producthunt.com, some through X shares, and about one in
 * twelve signs up. Its own generator, so the rest of the sample stays the same.
 */
export function demoProductHuntVisits(siteId: string, now: Date = new Date()): StoredEvent[] {
  const rand = rng(2024);
  const start = demoProductHuntStart(now).getTime();
  const end = now.getTime();
  const out: StoredEvent[] = [];
  let n = 0;
  let v = 0;
  for (let h = 0; start + h * HOUR < end && h < 24; h++) {
    const count = Math.round(productHuntCurve(h) * (0.85 + rand() * 0.3));
    for (let i = 0; i < count; i++) {
      let t = start + h * HOUR + Math.floor(rand() * HOUR);
      if (t >= end) continue;
      const visitor = `ph-${++v}`;
      const referrer = pick([["www.producthunt.com", 82], ["t.co", 10], ["www.linkedin.com", 4], ["", 4]], rand());
      const country = pick([["US", 38], ["IN", 12], ["GB", 8], ["DE", 7], ["CA", 5], ["FR", 4], ["BR", 4], ["NL", 3], ["ES", 3], ["AU", 3], ["JP", 2]], rand());
      const client = CLIENTS[Math.floor(rand() * CLIENTS.length)]!;
      const views = 1 + Math.floor(rand() * rand() * 4);
      for (let p = 0; p < views && t < end; p++) {
        const path = p === 0 ? pick([["/", 80], ["/pricing", 12], ["/blog/cookieless-analytics", 8]], rand()) : pick([["/pricing", 4], ["/signup", 3], ["/docs", 2], ["/changelog", 1]], rand());
        const view: StoredEvent = {
          event_id: `00000000-0000-4000-e000-${(++n).toString(16).padStart(12, "0")}`,
          site_id: siteId,
          ts: new Date(t).toISOString(),
          type: "pageview",
          name: "page_view",
          host: "example.com",
          path,
          referrer: p === 0 ? referrer : "example.com",
          utm: p === 0 && referrer.includes("producthunt") ? { utm_source: "producthunt" } : {},
          country,
          ...demoPlace(country, visitor),
          ...client,
          visitor_id: visitor,
          props: "{}",
        };
        out.push(view);
        if (path === "/signup" && rand() < 0.6 && t + 45_000 < end) {
          out.push({ ...view, event_id: `00000000-0000-4000-e000-${(++n).toString(16).padStart(12, "0")}`, ts: new Date(t + 45_000).toISOString(), type: "event", name: "signup", referrer: "", props: JSON.stringify({ plan: "free", method: "email" }) });
        }
        t += 25_000 + Math.floor(rand() * 140_000);
      }
    }
  }
  return out;
}

/** The launches every demo site starts with: today's Product Hunt launch (live) and a Show HN two days ago. */
export function demoLaunches(now: Date, signupGoalId: string | null): NewLaunch[] {
  const ph = demoProductHuntStart(now);
  const hn = new Date(Math.floor(now.getTime() / DAY) * DAY - 2 * DAY + 14 * HOUR);
  return [
    { name: "LogBeam 2.0 on Product Hunt", platform: "producthunt", postUrl: "https://www.producthunt.com/", startsAt: ph, endsAt: new Date(ph.getTime() + DAY), goalId: signupGoalId },
    { name: "Show HN: cookieless analytics", platform: "hackernews", postUrl: "https://news.ycombinator.com/", startsAt: hn, endsAt: new Date(hn.getTime() + DAY), goalId: signupGoalId },
  ];
}

/**
 * Seeds the demo launches into a site the first time anything of that site is read in this process. Demo mode
 * only: sites are created at runtime, so their launches cannot be seeded up front. `signupGoal` finds the site's
 * sign-up goal, so the rooms count sign-ups.
 */
export function withDemoLaunches(store: LaunchStore, signupGoal: (siteId: string) => Promise<string | null>, now: () => Date = () => new Date()): LaunchStore {
  const seeded = new Map<string, Promise<void>>();
  const seed = (siteId: string): Promise<void> => {
    let p = seeded.get(siteId);
    if (!p) {
      p = (async () => {
        const goal = await signupGoal(siteId);
        for (const l of demoLaunches(now(), goal)) await store.add(siteId, l);
      })();
      seeded.set(siteId, p);
    }
    return p;
  };
  return {
    list: async (siteId) => (await seed(siteId), store.list(siteId)),
    get: async (siteId, id) => (await seed(siteId), store.get(siteId, id)),
    byToken: (token) => store.byToken(token),
    add: async (siteId, input) => (await seed(siteId), store.add(siteId, input)),
    end: (siteId, id, at) => store.end(siteId, id, at),
    setShareToken: (siteId, id, token) => store.setShareToken(siteId, id, token),
    remove: (siteId, id) => store.remove(siteId, id),
  };
}
