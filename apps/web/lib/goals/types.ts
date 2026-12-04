/**
 * A goal is a conversion the site owner cares about: visiting a page (pattern) or sending a
 * custom event. Goals are definitions stored in Postgres; conversions are computed from
 * ClickHouse at query time, so a new goal also covers past traffic.
 */
export type GoalKind = "page" | "event";

/** What a goal matches. Shared with funnel steps. */
export interface GoalMatcher {
  kind: GoalKind;
  /** Page path pattern ("/pricing", "/blog/*", "/docs/**") or exact event name ("signup"). */
  match: string;
}

export interface Goal extends GoalMatcher {
  id: string;
  siteId: string;
  name: string;
  createdAt: Date;
}

export interface NewGoal extends GoalMatcher {
  name: string;
}

export type CreateResult = { ok: true; goal: Goal } | { ok: false; error: "duplicate" | "limit" };

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface GoalStore {
  /** Oldest first, so the order on screen is stable. */
  list(siteId: string): Promise<Goal[]>;
  /** Fails on a second goal with the same kind and match, or past MAX_GOALS_PER_SITE. */
  create(siteId: string, input: NewGoal): Promise<CreateResult>;
  /** Only deletes a goal of this site. Returns whether one was deleted. */
  delete(siteId: string, id: string): Promise<boolean>;
}

/** Keeps the goals query bounded: one ClickHouse scan computes every goal of a site. */
export const MAX_GOALS_PER_SITE = 50;
