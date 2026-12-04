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
  createdAt: Date;
}

export interface NewFunnel {
  name: string;
  steps: FunnelStep[];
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
