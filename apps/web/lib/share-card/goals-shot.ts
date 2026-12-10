import { formatCount, formatRate } from "../format";
import type { GoalsReport } from "../goals/report";
import { periodPhrase } from "./revenue-shot";
import { plural, SHOT_ROWS, type CardShot, type ShotRow } from "./model";
import type { ShareOptions } from "./options";

export interface GoalsShotInput {
  options: Pick<ShareOptions, "hideNumbers">;
  site: { name: string; domain: string };
  rangeLabel: string;
  report: GoalsReport;
}

/** Rings the picture draws at most. */
export const GOAL_RINGS = 3;

/**
 * A site's goals as the data of its share image: the busiest goal in the headline ("12% of visitors reached
 * Signup"), every goal as a row with the share of visitors who reached it, and the top ones as filled rings. A goal
 * is "reached", never "converted": only a purchase is a conversion. Hidden numbers keep the shares only.
 */
export function goalsShot(input: GoalsShotInput): CardShot {
  const { report, options, site, rangeLabel } = input;
  const period = rangeLabel.toLowerCase();
  const goals = [...report.rows].sort((a, b) => b.visitors - a.visitors);
  const max = Math.max(1, ...goals.slice(0, SHOT_ROWS).map((g) => g.visitors));
  const rows: ShotRow[] = goals.slice(0, SHOT_ROWS).map((g) => ({
    key: g.id,
    label: g.name,
    share: formatRate(g.rate),
    bar: g.visitors / max,
    value: options.hideNumbers ? null : formatCount(g.visitors),
    mark: null,
  }));
  const top = goals[0];
  const count = plural(goals.length, "goal", "goals");

  let headline: string;
  let sub: string;
  if (!top) {
    headline = "No goals yet";
    sub = site.domain;
  } else if (top.visitors === 0) {
    headline = `No goals reached ${periodPhrase(rangeLabel)}`;
    sub = `${count} tracked on ${site.domain}`;
  } else {
    headline = `${formatRate(top.rate)} of visitors reached ${top.name}`;
    sub = options.hideNumbers
      ? `Across ${count} in the ${period}`
      : `${plural(top.visitors, "person", "people")} ${periodPhrase(rangeLabel)}, out of ${formatCount(report.totalVisitors)} visitors`;
  }

  return {
    site: { name: site.name, domain: site.domain },
    range: rangeLabel,
    section: { title: "Goals", tab: null, icon: "target" },
    headline,
    sub,
    rows,
    hero: { kind: "rings", goals: goals.slice(0, GOAL_RINGS).map((g) => ({ name: g.name, rate: g.rate ?? 0, share: formatRate(g.rate) })) },
  };
}
