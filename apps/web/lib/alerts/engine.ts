import type { Explanation } from "../insights/explain";
import { DROP_COOLDOWN_MS, DROP_WINDOW_MINUTES, SPIKE_COOLDOWN_MS, SPIKE_WINDOW_MINUTES, type AlertStore, type TrafficAlert } from "./types";

/** What fired, as every channel reports it. */
export interface AlertEvent {
  alert: TrafficAlert;
  site: { id: string; domain: string; workspaceId: string };
  /** Visitors in the window that triggered it. */
  visitors: number;
  /** For drops: visitors in the window before, which reached the threshold. */
  previousVisitors: number | null;
  windowMinutes: number;
  at: Date;
  /**
   * Why it happened (lib/insights), against the same window a day earlier for spikes and the day before for drops.
   * Null when it could not be worked out: the alert is still sent.
   */
  explanation: Explanation | null;
}

/** A span of time, end exclusive. */
export interface Span {
  start: Date;
  end: Date;
}

export interface AlertEngineDeps {
  store: Pick<AlertStore, "listAll" | "markFired">;
  /** Visitors from `start` to `end`, counted as the dashboard counts them in the site's time zone. */
  visitors(siteId: string, start: Date, end: Date): Promise<number>;
  /** Null for a site that is gone; its alerts are skipped (the database drops them with it). */
  site(siteId: string): Promise<AlertEvent["site"] | null>;
  /** Explains the change from `previous` to `current` (see lib/insights). Optional: without it alerts carry no reason. */
  explain?(siteId: string, current: Span, previous: Span): Promise<Explanation>;
  deliver(event: AlertEvent): Promise<void>;
  now?: () => Date;
  onError?: (err: unknown, alertId: string) => void;
}

export interface AlertRun {
  checked: number;
  fired: number;
  failed: number;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** The windows an alert's explanation compares: a spike's window with the same one a day earlier (so the time of day is alike), a drop's day with the day before. */
export function explainSpans(kind: TrafficAlert["kind"], windowMinutes: number, at: Date): { current: Span; previous: Span } {
  const t = at.getTime();
  const span = windowMinutes * MINUTE;
  const current = { start: new Date(t - span), end: at };
  const back = kind === "spike" ? DAY : span;
  return { current, previous: { start: new Date(t - span - back), end: new Date(t - back) } };
}

/**
 * One pass over every alert, run every few minutes by /api/cron/traffic-alerts. An alert still in its cooldown is
 * not even counted. A firing alert is claimed (last_fired_at set, compare-and-set) before it is sent, so two
 * overlapping runs never send it twice; if sending fails the claim is undone and the next run tries again.
 */
export function createAlertEngine(deps: AlertEngineDeps) {
  const now = deps.now ?? (() => new Date());

  async function explain(alert: TrafficAlert, windowMinutes: number, at: Date): Promise<Explanation | null> {
    if (!deps.explain) return null;
    const { current, previous } = explainSpans(alert.kind, windowMinutes, at);
    try {
      return await deps.explain(alert.siteId, current, previous);
    } catch (err) {
      // The reason is a bonus: the alert itself still goes out.
      deps.onError?.(err, alert.id);
      return null;
    }
  }

  async function evaluate(alert: TrafficAlert, at: Date): Promise<Omit<AlertEvent, "alert" | "site" | "at" | "explanation"> | null> {
    const t = at.getTime();
    if (alert.kind === "spike") {
      const visitors = await deps.visitors(alert.siteId, new Date(t - SPIKE_WINDOW_MINUTES * MINUTE), at);
      return visitors >= alert.threshold ? { visitors, previousVisitors: null, windowMinutes: SPIKE_WINDOW_MINUTES } : null;
    }
    const span = DROP_WINDOW_MINUTES * MINUTE;
    const visitors = await deps.visitors(alert.siteId, new Date(t - span), at);
    if (visitors >= alert.threshold) return null;
    const previousVisitors = await deps.visitors(alert.siteId, new Date(t - 2 * span), new Date(t - span));
    return previousVisitors >= alert.threshold ? { visitors, previousVisitors, windowMinutes: DROP_WINDOW_MINUTES } : null;
  }

  return {
    async run(): Promise<AlertRun> {
      const at = now();
      const result: AlertRun = { checked: 0, fired: 0, failed: 0 };
      for (const alert of await deps.store.listAll()) {
        const cooldown = alert.kind === "spike" ? SPIKE_COOLDOWN_MS : DROP_COOLDOWN_MS;
        if (alert.lastFiredAt && at.getTime() - alert.lastFiredAt.getTime() < cooldown) continue;
        result.checked++;
        try {
          const site = await deps.site(alert.siteId);
          if (!site) continue;
          const hit = await evaluate(alert, at);
          if (!hit) continue;
          if (!(await deps.store.markFired(alert.id, at, alert.lastFiredAt))) continue;
          try {
            await deps.deliver({ alert, site, at, ...hit, explanation: await explain(alert, hit.windowMinutes, at) });
          } catch (err) {
            await deps.store.markFired(alert.id, alert.lastFiredAt, at);
            throw err;
          }
          result.fired++;
        } catch (err) {
          result.failed++;
          deps.onError?.(err, alert.id);
        }
      }
      return result;
    },
  };
}
