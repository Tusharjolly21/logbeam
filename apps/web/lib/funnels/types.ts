import type { GoalMatcher } from "../goals/types";

/**
 * A funnel is an ordered list of steps. Each step is a copy of a goal's matcher taken when
 * the funnel is saved, so deleting or renaming a goal later never breaks a funnel.
 */
export interface FunnelStep extends GoalMatcher {
  name: string;
}

export interface Funnel {
  id: string;
  siteId: string;
  name: string;
  steps: FunnelStep[];
  /** How long a visitor has from the first step to each later one, in days. 1 means the same day in the site's time zone. */
  windowDays: number;
  createdAt: Date;
}

export interface NewFunnel {
  name: string;
  steps: FunnelStep[];
  /** Defaults to DEFAULT_WINDOW_DAYS. */
  windowDays?: number;
}

export type CreateFunnelResult = { ok: true; funnel: Funnel } | { ok: false; error: "duplicate" | "limit" };

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface FunnelStore {
  /** Oldest first. */
  list(siteId: string): Promise<Funnel[]>;
  /** Fails on a second funnel with the same name, or past MAX_FUNNELS_PER_SITE. */
  create(siteId: string, input: NewFunnel): Promise<CreateFunnelResult>;
  delete(siteId: string, id: string): Promise<boolean>;
}

export const MIN_STEPS = 2;
export const MAX_STEPS = 8;
export const MAX_FUNNELS_PER_SITE = 20;

/** Completion windows offered in the form. Longer windows need Product mode to mean anything. */
export const WINDOW_CHOICES = [1, 2, 3, 7, 14, 30] as const;
export const DEFAULT_WINDOW_DAYS = 1;
export const MAX_WINDOW_DAYS = 30;

/** "Same day" for 1, otherwise "Within 7 days". */
export function windowLabel(days: number): string {
  return days <= 1 ? "Same day" : `Within ${days} days`;
}
