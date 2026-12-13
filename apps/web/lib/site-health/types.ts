import type { RefusalSignal } from "@logbeam/sites";

/**
 * Site health: a live site that stops being counted tells its owner, in the dashboard and by email, instead of
 * failing quietly. Two problems:
 * - refused: the collector turns the site's visits away (wrong origin, broken data) and nothing has been counted since.
 * - stopped: no visit counted for well over the time the site usually takes to get several, at this time of day.
 *   Usually the tag was removed, the site is down, or a deploy broke the page.
 */
export type HealthProblem =
  | {
      kind: "refused";
      reason: RefusalSignal;
      /** For origin_not_allowed: the refused origin. Empty otherwise. */
      detail: string;
      /** The last visit counted before the refusals, null if none in the window. */
      lastEventAt: Date | null;
    }
  | {
      kind: "stopped";
      lastEventAt: Date;
      /** Visits an hour the site usually gets at this time of day. */
      usualPerHour: number;
    };

/** A site's counted visits (page views and custom events) in the recent window. */
export interface SiteActivity {
  siteId: string;
  /** Oldest counted visit in the window: how much history there is to compare with. */
  firstAt: Date;
  lastAt: Date;
  /** Counted events (page views and custom events) in the window. */
  events: number;
}

/** Reads counted visits (ClickHouse in production, memory in tests and demo mode). */
export interface ActivitySource {
  /** Every site with a counted event from `since` to `now`. `events` counts raw events, never fewer than visits. */
  recent(since: Date, now: Date): Promise<SiteActivity[]>;
  /**
   * Visits (sessions, not page views: one person reading ten pages is one visit) of one site on each of the `days`
   * days before `start`, during the span of `length` that starts at the same clock time. Index 0 is one day before,
   * index 1 two days before, and so on; always `days` entries. `length` is at most a day (a day gives daily totals).
   */
  visitsByDay(siteId: string, start: Date, length: number, days: number): Promise<number[]>;
}

/** The problem a site has, or had last. One per site (db/postgres/034_site_health.sql). */
export interface HealthIncident {
  siteId: string;
  problem: HealthProblem;
  startedAt: Date;
  notifiedAt: Date | null;
  resolvedAt: Date | null;
  /** When any incident of this site last emailed. */
  lastNotifiedAt: Date | null;
}

/** Persistence port for incidents. Every change is a compare-and-set, so overlapping job runs never double-send. */
export interface IncidentStore {
  get(siteId: string): Promise<HealthIncident | null>;
  listOpen(): Promise<HealthIncident[]>;
  /** Opens an incident unless one is open already. Returns whether it opened one. */
  open(siteId: string, problem: HealthProblem, at: Date): Promise<boolean>;
  /** Updates what an open incident says (the cause can change while it lasts). */
  refresh(siteId: string, problem: HealthProblem): Promise<void>;
  /**
   * Claims the open incident's email: only if it has not emailed and the site's last email is older than
   * `cooldownSince`. Returns the previous lastNotifiedAt to hand back to `unclaimNotify` if sending fails, or
   * undefined when there is nothing to claim.
   */
  claimNotify(siteId: string, at: Date, cooldownSince: Date): Promise<{ previous: Date | null } | undefined>;
  unclaimNotify(siteId: string, previous: Date | null): Promise<void>;
  /** Closes the open incident. Returns it as it was, or null if none was open. */
  resolve(siteId: string, at: Date): Promise<HealthIncident | null>;
}
