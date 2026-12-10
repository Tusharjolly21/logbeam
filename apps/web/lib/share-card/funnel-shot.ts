import { formatCount, formatRate, formatSpan } from "../format";
import type { FunnelReport } from "../funnels/report";
import { periodPhrase } from "./revenue-shot";
import { SHOT_ROWS, type CardShot, type ShotRow } from "./model";
import type { ShareOptions } from "./options";

export interface FunnelShotInput {
  options: Pick<ShareOptions, "hideNumbers">;
  site: { name: string; domain: string };
  rangeLabel: string;
  report: FunnelReport;
}

/**
 * One funnel as the data of its share image: how many got from its first step to its last ("12% went from Pricing
 * to Paid"), each step as a row with the share of starters still there, and the steps as narrowing columns with the
 * drop between them. Hidden numbers keep the shares and the time it takes, never how many people.
 */
export function funnelShot(input: FunnelShotInput): CardShot {
  const { report, options, site, rangeLabel } = input;
  const steps = report.steps;
  const first = steps[0];
  const last = steps.at(-1);
  const rows: ShotRow[] = steps.slice(0, SHOT_ROWS).map((s, i) => ({
    key: String(i),
    label: s.name,
    share: formatRate(s.ofFirst),
    bar: s.ofFirst ?? 0,
    value: options.hideNumbers ? null : formatCount(s.visitors),
    mark: null,
  }));
  const time = report.avgCompletionMs === null ? null : `${formatSpan(report.avgCompletionMs / 1000)} to finish on average`;

  let headline: string;
  let sub: string;
  if (!first || !last || report.conversion === null) {
    headline = `No one started ${report.funnel.name} ${periodPhrase(rangeLabel)}`;
    sub = site.domain;
  } else {
    headline = `${formatRate(report.conversion)} went from ${first.name} to ${last.name}`;
    const people = `${formatCount(first.visitors)} started, ${formatCount(last.visitors)} finished`;
    sub = options.hideNumbers ? (time ? time.charAt(0).toUpperCase() + time.slice(1) : `${steps.length} steps, ${rangeLabel.toLowerCase()}`) : [people, time].filter(Boolean).join(" · ");
  }

  return {
    site: { name: site.name, domain: site.domain },
    range: rangeLabel,
    section: { title: "Funnels", tab: report.funnel.name, icon: "funnel" },
    headline,
    sub,
    rows,
    hero: {
      kind: "funnel",
      steps: steps.slice(0, SHOT_ROWS).map((s, i) => {
        const before = i > 0 ? steps[i - 1]!.visitors : 0;
        return { name: s.name, kept: s.ofFirst ?? 0, share: formatRate(s.ofFirst), drop: i > 0 && before > 0 && s.dropped > 0 ? `−${formatRate(s.dropped / before)}` : null };
      }),
    },
  };
}
