import type { ProblemsReport } from "../stats/problems";
import type { Tip } from "./types";

/**
 * Tips from the problems add-on: broken pages, rage clicks and forms people leave. These are facts the add-on saw, so
 * they need no test, only enough of them that one stray visitor does not make a tip.
 */

/** A broken page needs this many visits. */
export const MIN_BROKEN_HITS = 3;
/** A rage-click spot needs this many bursts of clicks... */
export const MIN_RAGE_BURSTS = 3;
/** ...from at least this many different visitors, so one impatient person is not a pattern. */
export const MIN_RAGE_VISITORS = 2;
/** A form needs this many starts before how many are left says anything... */
export const MIN_FORM_STARTS = 10;
/** ...at least this many left... */
export const MIN_FORM_LEFT = 5;
/** ...and at least this share of starts left. */
export const MIN_FORM_LEFT_SHARE = 0.25;

export function problemTips(report: ProblemsReport | null): Tip[] {
  if (!report) return [];
  const out: Tip[] = [];
  for (const page of report.notFound.pages) {
    if (page.hits < MIN_BROKEN_HITS) continue;
    // Name where they came from only when one known place sent most of them.
    const lead = page.sources[0];
    const from = lead && lead.from !== "" && lead.hits * 2 > page.hits ? { source: lead.from, hits: lead.hits } : null;
    out.push({ kind: "broken_page", path: page.path, hits: page.hits, from, last: page.last, impact: page.hits });
  }
  for (const spot of report.rage.spots) {
    if (spot.bursts < MIN_RAGE_BURSTS || spot.visitors < MIN_RAGE_VISITORS) continue;
    out.push({ kind: "rage_click", path: spot.path, target: spot.target, bursts: spot.bursts, clicks: spot.clicks, visitors: spot.visitors, impact: spot.visitors });
  }
  for (const f of report.forms.forms) {
    if (f.started < MIN_FORM_STARTS || f.left < MIN_FORM_LEFT || f.left / f.started < MIN_FORM_LEFT_SHARE) continue;
    out.push({ kind: "form_left", path: f.path, form: f.form, started: f.started, left: f.left, stoppedAt: f.stoppedAt, impact: f.left });
  }
  return out;
}
