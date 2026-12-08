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
}

export interface AlertEngineDeps {
  store: Pick<AlertStore, "listAll" | "markFired">;
  /** Visitors from `start` to `end`, counted as the dashboard counts them in the site's time zone. */
  visitors(siteId: string, start: Date, end: Date): Promise<number>;
  /** Null for a site that is gone; its alerts are skipped (the database drops them with it). */
  site(siteId: string): Promise<AlertEvent["site"] | null>;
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

/**
 * One pass over every alert, run every few minutes by /api/cron/traffic-alerts. An alert still in its cooldown is
 * not even counted. A firing alert is claimed (last_fired_at set, compare-and-set) before it is sent, so two
 * overlapping runs never send it twice; if sending fails the claim is undone and the next run tries again.
 */
export function createAlertEngine(deps: AlertEngineDeps) {
  const now = deps.now ?? (() => new Date());

  async function evaluate(alert: TrafficAlert, at: Date): Promise<Omit<AlertEvent, "alert" | "site" | "at"> | null> {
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
            await deps.deliver({ alert, site, at, ...hit });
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
