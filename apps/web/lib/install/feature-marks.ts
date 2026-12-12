import type { CrawlerSetup } from "../crawlers/setup-state";
import { lastSeenDay } from "../dashboard/last-seen";
import type { RevenueEmptyState } from "../revenue/readiness";
import { SETUP_FEATURES, type SetupFeature } from "./setup-prompt";

/*
 * What the install picker says next to each thing it can set up, so a site where most of it already works does not
 * read like a to-do list. Pure: the server reads the evidence, this decides the words.
 */

export type FeatureMark = { tone: "good" | "waiting"; label: string; detail: string };

export type FeatureMarks = Partial<Record<SetupFeature, FeatureMark>>;

/**
 * When each feature last sent data: a date, null for never, undefined when storage could not say (no mark then).
 * The script's own mark comes from the live install check on the page, so it turns On the moment the first visit lands.
 */
export interface FeatureEvidence {
  vitals: Date | null | undefined;
  scroll: Date | null | undefined;
  problems: Date | null | undefined;
  identify: Date | null | undefined;
  events: Date | null | undefined;
  /** Newest sale or refund, the rows the Revenue report counts. A sale means payments work, however it got here. */
  payments: Date | null | undefined;
  /** Revenue's empty state: "waiting" once a provider or a server key can send a sale. Null when it could not be read. */
  revenue: RevenueEmptyState | null;
  /** AI crawler reports: receiving, a key with no report yet, or off. */
  crawlers: CrawlerSetup;
}

export const ON_MARK: FeatureMark = { tone: "good", label: "On", detail: "Data is coming in" };

const seen = (at: Date | null | undefined): FeatureMark | undefined => (at instanceof Date ? ON_MARK : undefined);

/** Payments: On once a sale has come in, "Connected" while something can send one but none has yet. */
function paymentsMark(lastSale: Date | null | undefined, revenue: RevenueEmptyState | null, timeZone: string, now: Date): FeatureMark | undefined {
  if (lastSale instanceof Date) return { tone: "good", label: "On", detail: `Last sale came in ${lastSeenDay(lastSale, timeZone, now)}` };
  if (revenue?.kind === "waiting") return { tone: "good", label: "Connected", detail: "Sales show up as they happen" };
  return undefined;
}

/** `timeZone` is the site's, for the day a payment last came in. */
export function featureMarks(e: FeatureEvidence, timeZone = "UTC", now: Date = new Date()): FeatureMarks {
  const marks: FeatureMarks = {
    vitals: seen(e.vitals),
    scroll: seen(e.scroll),
    problems: seen(e.problems),
    identify: seen(e.identify),
    events: seen(e.events),
    crawlers:
      e.crawlers.kind === "receiving"
        ? { tone: "good", label: "On", detail: `Last report came in ${e.crawlers.lastDay}` }
        : e.crawlers.kind === "waiting"
          ? { tone: "waiting", label: "No report yet", detail: `Key made ${e.crawlers.keyDay}. Reports start once your server sends one.` }
          : undefined,
    revenue: paymentsMark(e.payments, e.revenue, timeZone, now),
  };
  return Object.fromEntries(Object.entries(marks).filter(([, m]) => m !== undefined)) as FeatureMarks;
}

/**
 * What Settings > Install ticks when it opens on a live site: everything not set up yet, so one copy adds it all.
 * A feature page's link (`?with=`) wins over this. Before the site is live the script comes first, so nothing is added.
 */
export function suggestedFeatures(marks: FeatureMarks, live: boolean): SetupFeature[] {
  return live ? SETUP_FEATURES.filter((f) => f !== "script" && !marks[f]) : [];
}
