import { findPlan, type BillingInterval, type Plan, type PlanCatalog } from "./plans";

/**
 * Provider-neutral subscription state, one row per workspace.
 * - trialing: no-card trial, ends at trialEndsAt.
 * - active: paid and current.
 * - past_due: a renewal failed and the provider is retrying; access continues.
 * - on_hold: retries exhausted; access stops until the payment method is fixed.
 * - cancelled: will not renew; access continues until currentPeriodEnd.
 * - expired: ended.
 */
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "on_hold" | "cancelled" | "expired";

export interface Subscription {
  workspaceId: string;
  planId: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  /** Null while the workspace has only had a trial. */
  provider: string | null;
  providerSubscriptionId: string | null;
  providerCustomerId: string | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  /** When the provider event that produced this state happened. Older events never overwrite newer state. */
  lastEventAt: Date;
}

export type EntitlementSource = "trial" | "paid" | "free" | "none";

export interface Entitlement {
  source: EntitlementSource;
  /** Null when source is "none". */
  plan: Plan | null;
  monthlyEvents: number;
  sites: number;
  seats: number;
  retentionMonths: number;
}

const fromPlan = (source: EntitlementSource, plan: Plan): Entitlement => ({
  source, plan, monthlyEvents: plan.monthlyEvents, sites: plan.sites, seats: plan.seats, retentionMonths: plan.retentionMonths,
});

/** What the workspace may use right now. Pure: same inputs, same answer. */
export function resolveEntitlement(sub: Subscription | null, catalog: PlanCatalog, now: Date): Entitlement {
  const fallback = catalog.free
    ? fromPlan("free", catalog.free)
    : { source: "none" as const, plan: null, monthlyEvents: 0, sites: 0, seats: 0, retentionMonths: 0 };
  if (!sub) return fallback;
  const plan = findPlan(catalog, sub.planId);
  // Retired plans must stay in the catalog while anyone pays for them; this only guards against config mistakes.
  if (!plan) return fallback;
  switch (sub.status) {
    case "trialing":
      return sub.trialEndsAt && now < sub.trialEndsAt ? fromPlan("trial", plan) : fallback;
    case "active":
    case "past_due":
      return fromPlan("paid", plan);
    case "cancelled":
      return sub.currentPeriodEnd && now < sub.currentPeriodEnd ? fromPlan("paid", plan) : fallback;
    case "on_hold":
    case "expired":
      return fallback;
  }
}
