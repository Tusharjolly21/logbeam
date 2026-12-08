/**
 * Core Web Vitals for LogBeam: LCP, INP, CLS, FCP and TTFB, measured once per page load with the
 * browser's PerformanceObserver and sent as one `web_vitals` event when the visitor leaves the page
 * (it is hidden or closed, or a single-page app moves to another page). The event goes through the
 * tracker, so consent, Do Not Track and Product mode ids apply as to any event. LogBeam stores it
 * apart from traffic: it never counts as a custom event or toward the plan's events.
 *
 * Script tag, next to the tracker:
 *   <script defer src="https://cdn.logbeam.io/vitals.js"></script>
 *
 * npm, after init():
 *   import { trackVitals } from "@logbeam/script";
 *   trackVitals();
 */
export const VITALS_EVENT = "web_vitals";

export interface Vitals {
  /** Largest Contentful Paint, ms. */
  lcp?: number;
  /** Interaction to Next Paint, ms. */
  inp?: number;
  /** Cumulative Layout Shift, unitless. */
  cls?: number;
  /** First Contentful Paint, ms. */
  fcp?: number;
  /** Time to First Byte, ms. */
  ttfb?: number;
}

/** The fields of PerformanceEntry subtypes this module reads. */
export interface PerfEntry {
  name?: string;
  startTime: number;
  duration?: number;
  /** layout-shift */
  value?: number;
  hadRecentInput?: boolean;
  /** event timing */
  interactionId?: number;
}

/**
 * Turns performance entries into the five metrics, with the same rules as Google's web-vitals
 * library: paints after the page was first hidden don't count, CLS is the largest session window
 * (shifts less than 1 s apart, at most 5 s long, ignoring those right after input), and INP is the
 * slowest interaction, or the 98th percentile once there are 50 or more.
 */
/**
 * `hiddenAt` is when the page was first hidden: 0 when it loaded in the background, so its paints
 * don't count. The report is sent when the page is hidden, so later paints never arrive.
 */
export function createVitalsCollector(hiddenAt = Infinity) {
  let fcp: number | undefined;
  let lcp: number | undefined;
  let ttfb: number | undefined;
  let firstInput: number | undefined;
  let cls = 0;
  let win = 0;
  let winStart = 0;
  let winLast = -Infinity;
  let shifted = false;
  const interactions = new Map<number, number>();
  return {
    paint(e: PerfEntry) {
      if (e.name === "first-contentful-paint" && e.startTime < hiddenAt) fcp = e.startTime;
    },
    largestPaint(e: PerfEntry) {
      if (e.startTime < hiddenAt) lcp = e.startTime;
    },
    layoutShift(e: PerfEntry) {
      if (e.hadRecentInput || !e.value) return;
      win = e.startTime - winLast < 1000 && e.startTime - winStart < 5000 ? win + e.value : ((winStart = e.startTime), e.value);
      winLast = e.startTime;
      shifted = true;
      cls = Math.max(cls, win);
    },
    interaction(e: PerfEntry) {
      if (e.interactionId) interactions.set(e.interactionId, Math.max(interactions.get(e.interactionId) ?? 0, e.duration ?? 0));
    },
    firstInputDelay(e: PerfEntry) {
      firstInput ??= e.duration ?? 0;
    },
    responseStart(ms: number) {
      if (ms >= 0) ttfb = ms;
    },
    /** The metrics known so far, rounded, or null when there are none. */
    report(): Vitals | null {
      const slowest = [...interactions.values()].sort((a, b) => b - a);
      const inp = slowest.length ? slowest[Math.min(slowest.length - 1, Math.floor(slowest.length / 50))] : firstInput;
      const v: Vitals = {};
      const set = (k: keyof Vitals, n: number | undefined) => n !== undefined && (v[k] = Math.round(n));
      set("lcp", lcp);
      set("inp", inp);
      // CLS is only known once something could have shifted: after a paint.
      if (shifted || fcp !== undefined) v.cls = Math.round(cls * 10_000) / 10_000;
      set("fcp", fcp);
      set("ttfb", ttfb);
      return Object.keys(v).length ? v : null;
    },
  };
}

export type VitalsCollector = ReturnType<typeof createVitalsCollector>;

export interface VitalsEnv {
  /** Observes buffered entries of a type; returns a function that delivers entries still pending, or undefined when unsupported. */
  observe(type: string, onEntry: (e: PerfEntry) => void, options?: Record<string, unknown>): (() => void) | undefined;
  /** The navigation's responseStart in ms, if known. */
  responseStart(): number | undefined;
  hidden(): boolean;
  /** Calls `fn` when the page is hidden and before it changes to another page. Runs before the tracker's own flush. */
  onLeave(fn: () => void): void;
}

/** Measures the page's vitals and calls `report` once, when the visitor leaves the page. */
export function observeVitals(report: (v: Vitals) => void, env: VitalsEnv = browserVitalsEnv()) {
  const c = createVitalsCollector(env.hidden() ? 0 : Infinity);
  const pending = [
    env.observe("paint", (e) => c.paint(e)),
    env.observe("largest-contentful-paint", (e) => c.largestPaint(e)),
    env.observe("layout-shift", (e) => c.layoutShift(e)),
    env.observe("event", (e) => c.interaction(e), { durationThreshold: 40 }),
    env.observe("first-input", (e) => c.firstInputDelay(e)),
  ];
  const ttfb = env.responseStart();
  if (ttfb !== undefined) c.responseStart(ttfb);
  let sent = false;
  env.onLeave(() => {
    if (sent) return;
    sent = true;
    for (const take of pending) take?.();
    const v = c.report();
    if (v) report(v);
  });
}

interface ObserverLike {
  observe(options: Record<string, unknown>): void;
  takeRecords(): PerfEntry[];
}

export function browserVitalsEnv(w: Window = window): VitalsEnv {
  const PO = (w as unknown as { PerformanceObserver?: new (cb: (list: { getEntries(): PerfEntry[] }) => void) => ObserverLike }).PerformanceObserver;
  const doc = w.document;
  return {
    observe(type, onEntry, options = {}) {
      if (!PO) return undefined;
      try {
        const o = new PO((list) => list.getEntries().forEach(onEntry));
        o.observe({ type, buffered: true, ...options });
        return () => o.takeRecords().forEach(onEntry);
      } catch {
        return undefined; // Entry type not supported by this browser.
      }
    },
    responseStart() {
      const nav = w.performance?.getEntriesByType?.("navigation")[0] as { responseStart?: number } | undefined;
      return nav?.responseStart;
    },
    hidden: () => doc.visibilityState === "hidden",
    onLeave(fn) {
      // Capture phase, so these run before the tracker's own listeners flush its queue.
      doc.addEventListener("visibilitychange", () => doc.visibilityState === "hidden" && fn(), true);
      w.addEventListener("pagehide", fn, true);
      w.addEventListener("popstate", fn, true);
      const push = w.history.pushState;
      w.history.pushState = function (this: History, ...args: Parameters<History["pushState"]>) {
        fn();
        return push.apply(this, args);
      };
    },
  };
}
