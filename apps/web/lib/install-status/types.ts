/**
 * A site is "on hold" until LogBeam has received its first page view or custom event, and "live" after that.
 * The settings page polls this so a new install is confirmed the moment the snippet works.
 */
export type InstallState = "on_hold" | "live";

export interface InstallStatus {
  /** Server time the status was read at, ISO string. Lets the client say "2m ago" without trusting its own clock. */
  now: string;
  state: InstallState;
  /** Time of the most recent page view or custom event, ISO string; null while on hold. */
  lastEventAt: string | null;
}

/**
 * Data that only arrives once something beyond the tracking script is set up: custom events sent from the site's
 * code (not the link clicks the script records by itself), the web vitals, scroll depth and site problems add-ons, and identify
 * calls for signed-in users. "payments" is a sale or refund from a payment provider or the site's server: the same
 * rows the Revenue report counts.
 */
export type FeatureSignal = "custom_events" | "vitals" | "scroll" | "problem" | "identify" | "payments";

/** Read side: when did this site last send anything? ClickHouse in production, memory in tests and demo mode. */
export interface EventPresenceSource {
  /** Time of the newest page view or custom event for the site, or null if it has never sent one. */
  lastEventAt(siteId: string): Promise<Date | null>;
  /**
   * Time of the newest event of one feature, or null if it has never sent one. Tells "not set up" apart from
   * "set up, but quiet in the period on screen".
   */
  lastSeen(siteId: string, signal: FeatureSignal): Promise<Date | null>;
  /** Time of the oldest page view or custom event: when LogBeam started counting the site. Null if none yet. */
  firstEventAt(siteId: string): Promise<Date | null>;
}
