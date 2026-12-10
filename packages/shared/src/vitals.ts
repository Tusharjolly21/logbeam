import { PROBLEM_EVENTS, PROBLEM_TYPE, validProblem } from "./problems";

/**
 * Measurements from the optional add-ons (vitals.js, scroll.js, problems.js), sent through the tracker as events.
 *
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

/** The event the scroll add-on sends once per page view: how far down the page the visitor got. */
export const SCROLL_EVENT = "scroll_depth";
export const SCROLL_TYPE = "scroll";

/** `{ depth }` with depth a whole percent 0..100, and nothing else; else null. */
export function parseScroll(props: unknown): { depth: number } | null {
  if (typeof props !== "object" || props === null || Array.isArray(props)) return null;
  const keys = Object.keys(props);
  const depth = (props as Record<string, unknown>).depth;
  return keys.length === 1 && typeof depth === "number" && Number.isInteger(depth) && depth >= 0 && depth <= 100 ? { depth } : null;
}

/**
 * Events from the add-ons, stored under their own type so no traffic report or quota counts them:
 * the type to store, and the check their properties must pass.
 */
export const ADDON_EVENTS: Record<string, { type: string; valid(props: unknown): boolean }> = {
  [VITALS_EVENT]: { type: VITALS_TYPE, valid: (p) => parseVitals(p) !== null },
  [SCROLL_EVENT]: { type: SCROLL_TYPE, valid: (p) => parseScroll(p) !== null },
  ...Object.fromEntries(PROBLEM_EVENTS.map((name) => [name, { type: PROBLEM_TYPE, valid: (p: unknown) => validProblem(name, p) }])),
};

/** Types the add-ons' events are stored as. */
export const ADDON_TYPES: readonly string[] = [VITALS_TYPE, SCROLL_TYPE, PROBLEM_TYPE];
