import type { SiteDirectory } from "@logbeam/sites";

/**
 * Deletes stored events, and daily totals imported from other tools. ClickHouse in production (an
 * asynchronous mutation), memory in tests.
 * Implementations never throw for "nothing to delete".
 */
export interface EventPurger {
  /** Every site id that has at least one stored event. */
  listSiteIds(): Promise<string[]>;
  /** True while an earlier delete is still being applied, so a new run should wait rather than pile up work. */
  isBusy(): Promise<boolean>;
  /** Deletes events of these sites stored before `before`. Returns the rows that matched; 0 means nothing was started. */
  deleteBefore(siteIds: readonly string[], before: Date): Promise<number>;
  /** Deletes every event of these sites. */
  deleteSites(siteIds: readonly string[]): Promise<void>;
}

/** Months of events a workspace keeps, or null to keep everything. */
export type RetentionPolicy = (workspaceId: string) => Promise<number | null>;

export interface RetentionDeps {
  sites: SiteDirectory;
  purger: EventPurger;
  policy: RetentionPolicy;
  now: Date;
}

export interface RetentionGroup {
  months: number;
  /** Events stored before this instant were deleted. */
  cutoff: string;
  sites: number;
  /** Rows that matched; ReplacingMergeTree may count a retried event twice until merges run. */
  rows: number;
}

export type RetentionReport =
  | { status: "busy" }
  | {
      status: "done";
      retention: RetentionGroup[];
      /** Sites with stored events but no site row any more (deleted, or the immediate delete failed). */
      orphans: { sites: number; skipped?: "no_known_sites" };
      /** Workspaces whose policy lookup failed; their sites were left alone this run. */
      failedWorkspaces: string[];
    };
