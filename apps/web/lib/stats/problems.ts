/**
 * Site problems, from the problems add-on's `problem` events (see @logbeam/shared problems.ts): pages that were not
 * found and who links to them, rage clicks per element, and forms people started but left.
 *
 * Both stores answer with the same grouped counts (ProblemGroup); problemsReport() turns those into the report, so
 * the ranking and the form arithmetic live in one place.
 */
import { FORM_ABANDON_EVENT, FORM_SUBMIT_EVENT, NOT_FOUND_EVENT, RAGE_CLICK_EVENT } from "@logbeam/shared";
import type { DateRange } from "../range";

/** Most groups a store returns. A site with more distinct problems than this is shown its most frequent ones. */
export const MAX_PROBLEM_GROUPS = 5000;
/** Sources shown under each broken page. */
export const SOURCES_PER_PAGE = 3;

/**
 * Problem events counted by event name, page and what they are about. `key`: where the visitor came from (not found),
 * the element (rage click) or the form. `detail`: the last field touched (form left), "1" for a visitor who came back
 * to send a form they had left (form sent), else "".
 */
export interface ProblemGroup {
  name: string;
  path: string;
  key: string;
  detail: string;
  /** Events (each event id once). */
  count: number;
  /** Distinct visitors among them. */
  visitors: number;
  /** Clicks in all of them (rage clicks only, else 0). */
  clicks: number;
  /** The newest, ISO 8601 to the second ("2026-12-09T10:00:00Z"). */
  last: string;
}

export interface BrokenPage {
  path: string;
  /** Times a visitor landed on it. */
  hits: number;
  last: string;
  /** Where visitors came from, most first: a path on the site, another site's host, or "" when unknown. */
  sources: { from: string; hits: number }[];
}

export interface RageSpot {
  path: string;
  /** How the add-on named the element: `button "Pay"`, `img#hero`. */
  target: string;
  /** Bursts of clicks. */
  bursts: number;
  clicks: number;
  visitors: number;
}

export interface FormDropOff {
  path: string;
  form: string;
  /** Visitors who typed in it: left + sent, without counting twice someone who left and came back. */
  started: number;
  sent: number;
  /** Started but never sent. */
  left: number;
  /** The field most of them stopped at, with how many. Null when none were left. */
  stoppedAt: { field: string; count: number } | null;
}

export interface ProblemsReport {
  notFound: { hits: number; pages: BrokenPage[] };
  rage: { bursts: number; spots: RageSpot[] };
  forms: { started: number; left: number; forms: FormDropOff[] };
}

export interface ProblemStats {
  /** Problem events in range, grouped (see ProblemGroup), each event id once, at most MAX_PROBLEM_GROUPS. */
  problemGroups(siteId: string, range: DateRange): Promise<ProblemGroup[]>;
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Turns grouped counts into the report: each list ranked most first (ties by name), at most `limit` rows each. */
export function problemsReport(groups: readonly ProblemGroup[], limit: number): ProblemsReport {
  const pages = new Map<string, BrokenPage>();
  const spots: RageSpot[] = [];
  const forms = new Map<string, FormDropOff & { returned: number; fields: Map<string, number> }>();
  for (const g of groups) {
    if (g.name === NOT_FOUND_EVENT) {
      const p = pages.get(g.path) ?? { path: g.path, hits: 0, last: "", sources: [] };
      p.hits += g.count;
      if (g.last > p.last) p.last = g.last;
      const s = p.sources.find((x) => x.from === g.key);
      if (s) s.hits += g.count;
      else p.sources.push({ from: g.key, hits: g.count });
      pages.set(g.path, p);
    } else if (g.name === RAGE_CLICK_EVENT) {
      spots.push({ path: g.path, target: g.key, bursts: g.count, clicks: g.clicks, visitors: g.visitors });
    } else if (g.name === FORM_ABANDON_EVENT || g.name === FORM_SUBMIT_EVENT) {
      const id = `${g.path}\u0000${g.key}`;
      const f = forms.get(id) ?? { path: g.path, form: g.key, started: 0, sent: 0, left: 0, stoppedAt: null, returned: 0, fields: new Map() };
      if (g.name === FORM_SUBMIT_EVENT) {
        f.sent += g.count;
        if (g.detail === "1") f.returned += g.count;
      } else {
        f.left += g.count;
        f.fields.set(g.detail, (f.fields.get(g.detail) ?? 0) + g.count);
      }
      forms.set(id, f);
    }
  }

  const brokenPages = [...pages.values()]
    .map((p) => ({ ...p, sources: p.sources.sort((a, b) => b.hits - a.hits || byText(a.from, b.from)).slice(0, SOURCES_PER_PAGE) }))
    .sort((a, b) => b.hits - a.hits || byText(a.path, b.path));
  spots.sort((a, b) => b.bursts - a.bursts || b.clicks - a.clicks || byText(a.path, b.path) || byText(a.target, b.target));

  const formRows: FormDropOff[] = [...forms.values()].map(({ returned, fields, ...f }) => {
    // A visitor who switched away (counted as left) and came back to send it did not leave in the end.
    const left = Math.max(0, f.left - returned);
    const [field, count] = [...fields].sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))[0] ?? ["", 0];
    return { ...f, left, started: f.sent + left, stoppedAt: left > 0 && count > 0 ? { field, count: Math.min(count, left) } : null };
  });
  formRows.sort((a, b) => b.left - a.left || b.started - a.started || byText(a.path, b.path) || byText(a.form, b.form));

  return {
    notFound: { hits: brokenPages.reduce((n, p) => n + p.hits, 0), pages: brokenPages.slice(0, limit) },
    rage: { bursts: spots.reduce((n, s) => n + s.bursts, 0), spots: spots.slice(0, limit) },
    forms: { started: formRows.reduce((n, f) => n + f.started, 0), left: formRows.reduce((n, f) => n + f.left, 0), forms: formRows.slice(0, limit) },
  };
}

/** Share of started forms that were left, 0..1, or null when none were started. */
export const leftRate = (f: { started: number; left: number }): number | null => (f.started ? f.left / f.started : null);

/** The grouping key and detail of one problem event, from its name and properties. Mirrors the ClickHouse query. */
export function problemKey(name: string, props: Record<string, unknown>): { key: string; detail: string; clicks: number } {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  switch (name) {
    case NOT_FOUND_EVENT:
      return { key: str(props.from), detail: "", clicks: 0 };
    case RAGE_CLICK_EVENT:
      return { key: str(props.target), detail: "", clicks: typeof props.clicks === "number" ? props.clicks : 0 };
    case FORM_ABANDON_EVENT:
      return { key: str(props.form), detail: str(props.field), clicks: 0 };
    default:
      return { key: str(props.form), detail: props.returned === true ? "1" : "", clicks: 0 };
  }
}
