import type { Point, Summary } from "./types";

/** Every metric the "All metrics" view can draw from the overview series and summary. */
export type MetricKey = "visitors" | "pageviews" | "viewsPerVisitor";

export interface MetricDef {
  key: MetricKey;
  label: string;
  /** One line on what the number means. */
  hint: string;
  /** The metric for one bucket of the chart. */
  at(point: Pick<Point, "visitors" | "pageviews">): number;
  /** The metric for a whole period. */
  of(summary: Summary): number;
  /** How to show a value. */
  format(value: number): string;
}

const ratio = (views: number, visitors: number) => (visitors > 0 ? views / visitors : 0);
const fixed = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

export const ALL_METRICS: readonly MetricDef[] = [
  {
    key: "visitors",
    label: "Unique visitors",
    hint: "Visitors, counted once per UTC day.",
    at: (p) => p.visitors,
    of: (s) => s.visitors,
    format: (v) => new Intl.NumberFormat("en").format(Math.round(v)),
  },
  {
    key: "pageviews",
    label: "Pageviews",
    hint: "Page views, each counted once however often it was retried.",
    at: (p) => p.pageviews,
    of: (s) => s.pageviews,
    format: (v) => new Intl.NumberFormat("en").format(Math.round(v)),
  },
  {
    key: "viewsPerVisitor",
    label: "Views per visitor",
    hint: "Pageviews divided by unique visitors. For a period it is the average over all of it, not the average of the days.",
    at: (p) => ratio(p.pageviews, p.visitors),
    of: (s) => ratio(s.pageviews, s.visitors),
    format: fixed,
  },
];

/** The metric for every bucket of the series, in order. */
export function metricSeries(def: MetricDef, series: readonly Point[]): number[] {
  return series.map((p) => def.at(p));
}
