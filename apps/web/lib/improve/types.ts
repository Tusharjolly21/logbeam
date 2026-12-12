import type { Engagement } from "../stats/sessions";
import type { ProblemsReport } from "../stats/problems";
import type { VitalsRow } from "../stats/vitals";
import type { AttributionRow } from "../revenue/types";
import type { Row } from "../stats/types";
import type { Funnel } from "../funnels/types";

/**
 * "What to improve": a short list of things to fix or try on a site, each one worked out from the site's own numbers
 * by a fixed rule, with no model and nothing guessed. A tip only shows when the data is big enough to back it (see
 * each rule's minimums) and, when it compares two groups, when the gap is too big to be chance (significance.ts).
 */

/** The vitals a page can be slow at, in the order tips prefer them. */
export const SPEED_METRICS = ["lcp", "inp", "cls"] as const;
export type SpeedMetric = (typeof SPEED_METRICS)[number];

/** The two devices whose bounce rates are compared. Tablets are too few on most sites to compare. */
export type ComparedDevice = "mobile" | "desktop";

/** One session count with its bounces, as the overview's bounce rate counts them. */
export interface Bounces {
  sessions: number;
  bounces: number;
}

export type Tip =
  /** A page visitors opened that was not found. `from`: the one place that sent most of them, when there is one. */
  | { kind: "broken_page"; path: string; hits: number; from: { source: string; hits: number } | null; last: string; impact: number }
  /** An element people clicked again and again. */
  | { kind: "rage_click"; path: string; target: string; bursts: number; clicks: number; visitors: number; impact: number }
  /** A form people start and then leave without sending. */
  | { kind: "form_left"; path: string; form: string; started: number; left: number; stoppedAt: { field: string; count: number } | null; impact: number }
  /** A page where many loads were rated poor on one vital. */
  | { kind: "slow_page"; path: string; metric: SpeedMetric; samples: number; poor: number; impact: number }
  /** A landing page whose visits bounce far more than visits that start anywhere else. */
  | { kind: "landing_bounce"; path: string; page: Bounces; rest: Bounces; impact: number }
  /** Visits on one device bounce far more than on the other. */
  | { kind: "device_bounce"; worse: ComparedDevice; better: ComparedDevice; worseStats: Bounces; betterStats: Bounces; impact: number }
  /** The step of a funnel where the most people stop. `step` is the index of the step they did not reach (1+). */
  | { kind: "funnel_leak"; funnelId: string; funnel: string; from: string; to: string; step: number; reached: number; went: number; impact: number }
  /** A source whose share of buyers is far above (or below) its share of visits. */
  | {
      kind: "buyer_source";
      direction: "more" | "fewer";
      source: string;
      buyers: number;
      allBuyers: number;
      visits: number;
      allVisits: number;
      revenueCents: number;
      currency: string;
      impact: number;
    };

export type TipKind = Tip["kind"];

/**
 * The page's three groups. "fix": something is broken, slow or annoying. "keep": visitors leave where they could go
 * on. "grow": something already works and could be used more.
 */
export type TipSection = "fix" | "keep" | "grow";

export const SECTION_OF: Record<TipKind, TipSection> = {
  broken_page: "fix",
  rage_click: "fix",
  form_left: "fix",
  slow_page: "fix",
  landing_bounce: "keep",
  device_bounce: "keep",
  funnel_leak: "keep",
  buyer_source: "grow",
};

export const SECTIONS: readonly TipSection[] = ["fix", "keep", "grow"];

/** What the rules read. Each part is null when it could not be read, and the other parts still give tips. */
export interface ImproveInput {
  /** The period's problems from the problems add-on; null when the site sent none or they could not be read. */
  problems: ProblemsReport | null;
  /** Vitals per page for each speed metric; null when they could not be read. Empty lists: no vitals in the period. */
  speed: Record<SpeedMetric, readonly VitalsRow[]> | null;
  /** Bounces of the whole site, and of visits starting on each of the busiest landing pages. */
  landing: { site: Bounces; pages: readonly { path: string; stats: Bounces }[] } | null;
  devices: Record<ComparedDevice, Bounces> | null;
  /** Saved funnels with the visitors who reached each step. */
  funnels: readonly { funnel: Pick<Funnel, "id" | "name" | "steps">; reached: readonly number[] }[] | null;
  /** First-touch buyers by source in the main currency, and the period's visits by source; null without sales. */
  buyers: { currency: string; bySource: readonly AttributionRow[]; visits: readonly Row[]; allVisits: number } | null;
}

export function bouncesOf(e: Engagement): Bounces {
  return { sessions: e.sessions, bounces: e.bounces };
}

export const rateOf = (b: Bounces): number => (b.sessions > 0 ? b.bounces / b.sessions : 0);
