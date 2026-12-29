/**
 * Traffic alerts, like Plausible's traffic spike notifications and Databuddy's anomaly alerts:
 * - spike: visitors in the last SPIKE_WINDOW_MINUTES reach the threshold. At most one every SPIKE_COOLDOWN_MS.
 * - drop: visitors in the last 24 hours fall below the threshold while the 24 hours before reached it, which
 *   usually means the tracking script broke or the site went down. A new site with little traffic never fires one.
 * Visitors are counted as the dashboard counts them. Each alert goes to one channel: email (the workspace's owners and
 * admins), Slack (an incoming webhook URL) or a webhook (a JSON POST signed with the alert's own secret).
 */
export const ALERT_KINDS = ["spike", "drop"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const ALERT_CHANNELS = ["email", "slack", "webhook"] as const;
export type AlertChannel = (typeof ALERT_CHANNELS)[number];

/** An hour, matching how often the alerts are checked (hourly, apps/cron): a shorter window would miss spikes between runs. */
export const SPIKE_WINDOW_MINUTES = 60;
export const SPIKE_COOLDOWN_MS = 12 * 3_600_000;
export const DROP_WINDOW_MINUTES = 24 * 60;
export const DROP_COOLDOWN_MS = 24 * 3_600_000;
export const MAX_ALERTS_PER_SITE = 20;
export const MAX_THRESHOLD = 100_000_000;

export interface TrafficAlert {
  id: string;
  siteId: string;
  kind: AlertKind;
  threshold: number;
  channel: AlertChannel;
  /** Sealed Slack or webhook URL; null for email. */
  targetSealed: string | null;
  /** The URL's host, shown instead of the URL. "" for email. */
  targetHint: string;
  /** Sealed webhook signing secret; null for other channels. */
  secretSealed: string | null;
  createdAt: Date;
  lastFiredAt: Date | null;
}

export type NewAlert = Pick<TrafficAlert, "kind" | "threshold" | "channel" | "targetSealed" | "targetHint" | "secretSealed">;

export type AddAlertResult = { ok: true; alert: TrafficAlert } | { ok: false; error: "limit" };

/** Persistence port. Postgres in production (db/postgres/030_traffic_alerts.sql), memory in tests and demo mode. */
export interface AlertStore {
  /** One site's alerts, oldest first. */
  list(siteId: string): Promise<TrafficAlert[]>;
  /** Every alert of every site, for the checking job. */
  listAll(): Promise<TrafficAlert[]>;
  add(siteId: string, alert: NewAlert): Promise<AddAlertResult>;
  /**
   * Compare-and-set of when the alert last fired: sets `at` only if it is still `previous`, so two overlapping runs
   * cannot both claim it. `at` null undoes a claim whose sending failed. Returns whether it changed.
   */
  markFired(id: string, at: Date | null, previous: Date | null): Promise<boolean>;
  /** Only removes an alert of this site (from the dashboard; tokens never delete). Returns whether one was removed. */
  remove(siteId: string, id: string): Promise<boolean>;
}
