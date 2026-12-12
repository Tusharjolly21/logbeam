import { higherThan } from "./significance";
import { rateOf, type Bounces, type ComparedDevice, type ImproveInput, type Tip } from "./types";

/**
 * Where visits end too soon: a landing page whose visits bounce far more than visits that start anywhere else, and
 * a device whose visits bounce far more than the other's. Bounces are the overview's (a session with one page view
 * and no custom event), read with the overview's own filters, so the numbers match it when the tip's link is
 * followed. Each needs enough sessions, a gap big enough to matter, and a gap too big to be chance.
 */

/** A landing page needs this many sessions, and so does the rest of the site. */
export const MIN_LANDING_SESSIONS = 50;
/** Its bounce rate must be at least this much higher than the rest's, in rate points (0.15 = 15 points). */
export const MIN_LANDING_GAP = 0.15;
/** Each device needs this many sessions. */
export const MIN_DEVICE_SESSIONS = 100;
/** One device's bounce rate must be at least this much higher than the other's. */
export const MIN_DEVICE_GAP = 0.1;

/** The rest of the site: every session not in visits that started on the page. Visits start on one page each. */
function restOf(site: Bounces, page: Bounces): Bounces {
  return { sessions: site.sessions - page.sessions, bounces: site.bounces - page.bounces };
}

const hits = (b: Bounces) => ({ hits: b.bounces, total: b.sessions });

/** Bounces above what the group would have at `rate`: how many sessions the gap stands for. */
const excess = (b: Bounces, rate: number) => b.bounces - b.sessions * rate;

export function landingTips(landing: ImproveInput["landing"]): Tip[] {
  if (!landing) return [];
  const tested = landing.pages
    .filter((p) => p.path !== "")
    .map((p) => ({ ...p, rest: restOf(landing.site, p.stats) }))
    .filter((p) => p.stats.sessions >= MIN_LANDING_SESSIONS && p.rest.sessions >= MIN_LANDING_SESSIONS && p.rest.bounces >= 0);
  return tested
    .filter((p) => rateOf(p.stats) - rateOf(p.rest) >= MIN_LANDING_GAP && higherThan(hits(p.stats), hits(p.rest), tested.length))
    .map((p): Tip => ({ kind: "landing_bounce", path: p.path, page: p.stats, rest: p.rest, impact: excess(p.stats, rateOf(p.rest)) }));
}

export function deviceTips(devices: ImproveInput["devices"]): Tip[] {
  if (!devices) return [];
  const { mobile, desktop } = devices;
  if (mobile.sessions < MIN_DEVICE_SESSIONS || desktop.sessions < MIN_DEVICE_SESSIONS) return [];
  const [worse, better]: [ComparedDevice, ComparedDevice] = rateOf(mobile) >= rateOf(desktop) ? ["mobile", "desktop"] : ["desktop", "mobile"];
  const w = devices[worse];
  const b = devices[better];
  // Both orders are possible, so this is two tries.
  if (rateOf(w) - rateOf(b) < MIN_DEVICE_GAP || !higherThan(hits(w), hits(b), 2)) return [];
  return [{ kind: "device_bounce", worse, better, worseStats: w, betterStats: b, impact: excess(w, rateOf(b)) }];
}
