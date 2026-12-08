/**
 * Core Web Vitals. The vitals add-on (packages/script, vitals.js) measures them once per page load
 * and sends them through the tracker as the event `web_vitals`, so consent, Do Not Track and Product
 * mode ids work as for any event. The collector stores them under their own type, `vitals`, which
 * every traffic query leaves out: they never count as a custom event, a page view, an interaction
 * that ends a bounce, or a billable event.
 */

/** The event name the add-on sends. Custom events cannot take it with other properties. */
export const VITALS_EVENT = "web_vitals";
/** The stored event type. */
export const VITALS_TYPE = "vitals";

export const VITAL_METRICS = ["lcp", "inp", "cls", "fcp", "ttfb"] as const;
export type VitalMetric = (typeof VITAL_METRICS)[number];
export type Vitals = Partial<Record<VitalMetric, number>>;

/** Upper bounds that drop broken measurements: 10 minutes for the timings, 100 for layout shift. */
const MAX: Record<VitalMetric, number> = { lcp: 600_000, inp: 600_000, cls: 100, fcp: 600_000, ttfb: 600_000 };

/** The metrics in `props` when they are only known metrics with plausible values and at least one is set; else null. */
export function parseVitals(props: unknown): Vitals | null {
  if (typeof props !== "object" || props === null || Array.isArray(props)) return null;
  const out: Vitals = {};
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (!(VITAL_METRICS as readonly string[]).includes(k)) return null;
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > MAX[k as VitalMetric]) return null;
    out[k as VitalMetric] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}
