import { dayLabel, type RetentionView } from "../dashboard/retention";
import { formatCount, formatRate } from "../format";
import type { CardShot, ShotRow } from "./model";
import type { ShareOptions } from "./options";

export interface ReturningShotInput {
  options: Pick<ShareOptions, "hideNumbers">;
  site: { name: string; domain: string };
  weeks: number;
  view: RetentionView;
}

/** Weeks-after rows the picture lists, and the newest cohorts its grid draws. */
export const RETURN_ROWS = 6;
export const GRID_COHORTS = 8;

/**
 * The share of new visitors back k weeks later, over the weeks that have finished, weighted by cohort size: the same
 * way the page's "Came back the next week" and "4 weeks later" are worked out, so the rows agree with them.
 */
function finishedAverages(view: RetentionView): (number | null)[] {
  return Array.from({ length: view.columns }, (_, i) => {
    let base = 0;
    let back = 0;
    for (const r of view.rows) {
      const cell = r.cells[i];
      if (!cell || cell.inProgress || r.visitors === 0) continue;
      base += r.visitors;
      back += cell.returned;
    }
    return base === 0 ? null : back / base;
  });
}

const later = (k: number) => (k === 1 ? "The next week" : `${k} weeks later`);

/**
 * Whether people come back, as the data of its share image: how many new visitors return the next week in the
 * headline, how many are still there week by week as rows, and the newest weeks of the returning grid as the visual.
 * Hidden numbers keep the rates and leave out how many new visitors there were.
 */
export function returningShot(input: ReturningShotInput): CardShot {
  const { view, options, site, weeks } = input;
  const range = `Last ${weeks} weeks`;
  const averages = finishedAverages(view).slice(0, RETURN_ROWS);
  const max = Math.max(0.0001, ...averages.map((a) => a ?? 0));
  const rows: ShotRow[] = averages.flatMap((a, i) => (a === null ? [] : [{ key: String(i + 1), label: later(i + 1), share: formatRate(a), bar: a / max, value: null, mark: null }]));
  const still = view.week4 !== null ? `${formatRate(view.week4)} still visit 4 weeks later` : null;

  let headline: string;
  let sub: string;
  if (view.newVisitors === 0) {
    headline = "Waiting for returning visitors";
    sub = site.domain;
  } else {
    headline = view.week1 !== null ? `${formatRate(view.week1)} of new visitors come back the next week` : options.hideNumbers ? `New visitors over the last ${weeks} weeks` : `${formatCount(view.newVisitors)} new visitors in the last ${weeks} weeks`;
    sub = options.hideNumbers
      ? (still ?? `Over the last ${weeks} weeks`).replace(/^./, (c) => c.toUpperCase())
      : [`${formatCount(view.newVisitors)} new visitors in the last ${weeks} weeks`, still].filter((x) => x && x !== headline).join(" · ") || site.domain;
  }

  return {
    site: { name: site.name, domain: site.domain },
    range,
    section: { title: "Returning visitors", tab: null, icon: "return" },
    headline,
    sub,
    rows,
    hero: {
      kind: "grid",
      rows: view.rows.slice(-GRID_COHORTS).map((r) => ({ label: dayLabel(r.week), cells: r.cells.map((c) => ({ rate: c.rate, running: c.inProgress })) })),
      max: view.maxRate,
    },
  };
}
