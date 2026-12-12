import type { Funnel } from "../funnels/types";
import type { DateRange } from "../range";
import type { RevenueStats } from "../revenue/types";
import { problemsReport, type ProblemStats } from "../stats/problems";
import type { FunnelStats, EngagementStats, StatsSource } from "../stats/types";
import type { VitalsStats } from "../stats/vitals";
import { checksOf, type AddonsSeen, type Check, type CheckArea } from "./checks";
import { allTips, sectionsOf, type SectionTips } from "./pick";
import { bouncesOf, SPEED_METRICS, type ImproveInput } from "./types";

/** Landing pages tested: the busiest ones by visits. */
export const LANDING_PAGES = 8;
/** Funnels read, oldest first (the Funnels page's order). */
export const MAX_FUNNELS = 10;
/** Rows read per list. More than any tip needs; a list that comes back full is treated as cut. */
const PAGE_ROWS = 100;
const SOURCE_ROWS = 1000;
const BUYER_ROWS = 500;

export type ImproveStats = StatsSource & EngagementStats & FunnelStats & VitalsStats & ProblemStats & Pick<RevenueStats, "revenueSummary" | "attribution">;

export interface ImproveDeps {
  stats: ImproveStats;
  /** The site's saved funnels, oldest first. */
  funnels: () => Promise<readonly Funnel[]>;
  /** When an add-on last sent data: null for never, undefined when it could not be told (readLastSeen). */
  lastSeen: (signal: "problem" | "vitals") => Promise<Date | null | undefined>;
}

export interface Improve {
  sections: SectionTips[];
  checks: Check[];
  /** Visitors in the period, as the overview counts them. */
  visitors: number;
}

const seenOf = (d: Date | null | undefined): boolean | null => (d === undefined ? null : d !== null);

/**
 * Reads everything the rules need, each area on its own: an area that fails to load is marked "Couldn't check" and
 * the others still give tips. Every number comes from the same store calls the other reports use, so a tip's
 * figures match the page its link opens.
 */
export async function loadImprove(deps: ImproveDeps, siteId: string, range: DateRange): Promise<Improve> {
  const { stats } = deps;
  const failed = new Set<CheckArea>();
  const part = async <T>(area: CheckArea, read: () => Promise<T>): Promise<T | null> => {
    try {
      return await read();
    } catch (e) {
      console.error(`improve: ${area} failed`, e);
      failed.add(area);
      return null;
    }
  };

  const summaryLoad = stats.summary(siteId, range);
  const [summary, problems, speed, landing, devices, funnels, buyers] = await Promise.all([
    summaryLoad,
    part("problems", async () => {
      const groups = await stats.problemGroups(siteId, range);
      return groups.length > 0 ? problemsReport(groups, PAGE_ROWS) : null;
    }),
    part("speed", async () => {
      const [lcp, inp, cls] = await Promise.all(SPEED_METRICS.map((m) => stats.vitalsBreakdown(siteId, range, "page", m, PAGE_ROWS)));
      return { lcp: lcp!, inp: inp!, cls: cls! };
    }),
    part("landing", async () => {
      const [site, entries] = await Promise.all([stats.engagement(siteId, range), stats.breakdown(siteId, range, "entry_page", LANDING_PAGES + 1)]);
      const named = entries.filter((r) => r.key !== "").slice(0, LANDING_PAGES);
      const pages = await Promise.all(
        named.map(async (r) => ({ path: r.key, stats: bouncesOf(await stats.engagement(siteId, range, [{ dimension: "entry_page", value: r.key }])) })),
      );
      return { site: bouncesOf(site), pages };
    }),
    part("devices", async () => {
      const [mobile, desktop] = await Promise.all(
        (["mobile", "desktop"] as const).map((d) => stats.engagement(siteId, range, [{ dimension: "device", value: d }])),
      );
      return { mobile: bouncesOf(mobile!), desktop: bouncesOf(desktop!) };
    }),
    part("funnels", async () => {
      const saved = (await deps.funnels()).slice(0, MAX_FUNNELS);
      return Promise.all(saved.map(async (f) => ({ funnel: f, reached: (await stats.funnel(siteId, range, f.steps, f.windowDays)).reached })));
    }),
    part("buyers", async () => {
      const { currency } = await stats.revenueSummary(siteId, range);
      if (!currency) return null;
      const [bySource, visits, total] = await Promise.all([
        stats.attribution(siteId, range, "source", currency, BUYER_ROWS),
        stats.breakdown(siteId, range, "source", SOURCE_ROWS),
        summaryLoad,
      ]);
      // A full list may be cut: its rows then do not add up to every buyer, and shares of them would be wrong.
      if (bySource.length >= BUYER_ROWS) throw new Error("too many buyer sources to add up");
      const allVisits = visits.length < SOURCE_ROWS ? visits.reduce((n, r) => n + r.visitors, 0) : total.visitors;
      return { currency, bySource, visits, allVisits };
    }),
  ]);

  const input: ImproveInput = { problems, speed, landing, devices, funnels, buyers };
  const vitalsEmpty = speed !== null && SPEED_METRICS.every((m) => speed[m].length === 0);
  // Only asked when an add-on's area is empty, to tell "never set up" from "quiet this period".
  const [problemSeen, vitalsSeen] = await Promise.all([
    problems === null && !failed.has("problems") ? deps.lastSeen("problem").then(seenOf, () => null) : Promise.resolve(true),
    vitalsEmpty ? deps.lastSeen("vitals").then(seenOf, () => null) : Promise.resolve(true),
  ]);
  const seen: AddonsSeen = { problems: problemSeen, vitals: vitalsSeen };

  const tips = allTips(input);
  return { sections: sectionsOf(tips), checks: checksOf(input, tips, failed, seen), visitors: summary.visitors };
}
