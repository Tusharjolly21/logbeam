import { findPlan, type BillingInterval, type Plan, type PlanCatalog } from "./plans";

/**
 * Provider-neutral subscription state, one row per workspace.
 * - trialing: the old no-card trial (before Dec 2026), ends at trialEndsAt. No longer started; rows that
 *   exist keep working until they end.
 * - active: paid and current, or in a card trial (trialEndsAt in the future): the customer entered a card at
 *   checkout and the provider charges it when the trial ends.
 * - past_due: a renewal failed and the provider is retrying; access continues.
 * - on_hold: retries exhausted; access stops until the payment method is fixed.
 * - cancelled: will not renew; access continues until currentPeriodEnd.
 * - expired: ended.
 */
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "on_hold" | "cancelled" | "expired";

/** A plan change the provider has accepted but applies later, at effectiveAt. */
export interface ScheduledChange {
  planId: string;
  interval: BillingInterval;
  effectiveAt: Date;
}

export interface Subscription {
  workspaceId: string;
  planId: string;
  interval: BillingInterval;
  status: SubscriptionStatus;
  /** Null while the workspace has only had an old no-card trial. */
  provider: string | null;
  providerSubscriptionId: string | null;
  providerCustomerId: string | null;
  /** End of the free trial: the no-card trial's end, or for a provider subscription the day the card is first charged. */
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  /** The customer cancelled; access continues until currentPeriodEnd, then the provider ends the subscription. */
  cancelAtPeriodEnd: boolean;
  /** Set while a downgrade waits for the next renewal. */
  scheduledChange: ScheduledChange | null;
  /** When the provider event that produced this state happened. Older events never overwrite newer state. */
  lastEventAt: Date;
}

/**
 * The provider name of a plan LogBeam gives for free (the founder's own workspace, a partner): no payment provider
 * charges it and it never ends on its own. It counts as paid, so its plan's limits apply in full. A checkout replaces it.
 */
export const COMPLIMENTARY_PROVIDER = "logbeam";

export function isComplimentary(sub: Subscription | null): boolean {
  return sub?.provider === COMPLIMENTARY_PROVIDER;
}

/** A complimentary plan for a workspace, effective now. It has no renewal date and nothing to cancel. */
export function complimentarySubscription(workspaceId: string, planId: string, now: Date): Subscription {
  return {
    workspaceId,
    planId,
    interval: "year",
    status: "active",
    provider: COMPLIMENTARY_PROVIDER,
    providerSubscriptionId: `comp_${workspaceId}`,
    providerCustomerId: null,
    trialEndsAt: null,
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    scheduledChange: null,
    lastEventAt: now,
  };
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
      return fromPlan(inCardTrial(sub, now) ? "trial" : "paid", plan);
    case "past_due":
      return fromPlan("paid", plan);
    case "cancelled":
      return sub.currentPeriodEnd && now < sub.currentPeriodEnd ? fromPlan("paid", plan) : fallback;
    case "on_hold":
    case "expired":
      return fallback;
  }
}

/**
 * Whether a provider subscription is still in its free trial: the card is on file and has not been charged yet.
 * The plan's limits apply in full; cancelling before trialEndsAt means the customer never pays.
 */
export function inCardTrial(sub: Subscription | null, now: Date): boolean {
  return !!sub && sub.provider !== null && sub.status === "active" && !!sub.trialEndsAt && now < sub.trialEndsAt;
}

/**
 * Whether checkout should start with the free trial: only for a workspace that never had a provider
 * subscription. A workspace that once had the old no-card trial may still take the card trial.
 */
export function trialEligible(sub: Subscription | null): boolean {
  return !sub?.provider;
}

/**
 * How many months of events a workspace keeps, or null to keep everything.
 *
 * Follows the entitlement while there is one. When access has lapsed (trial ended without paying, plan
 * on hold or expired) the data is not deleted at once: it keeps the retention of the plan it last had,
 * so a customer who pays a few days late finds their history. A workspace that never had a
 * subscription, or whose plan is no longer in the catalog, keeps everything.
 */
export function retentionMonthsFor(sub: Subscription | null, catalog: PlanCatalog, now: Date): number | null {
  const entitlement = resolveEntitlement(sub, catalog, now);
  if (entitlement.source !== "none") return entitlement.retentionMonths;
  return (sub && findPlan(catalog, sub.planId)?.retentionMonths) ?? null;
}

/**
 * Whether the payment provider may still charge for this subscription: paid and not cancelled or
 * expired. The old no-card trial has no provider, and a cancelled plan does not renew. A card trial counts:
 * the provider charges it when the trial ends. A complimentary plan does not: nobody charges it. Deleting a
 * workspace in this state would leave a subscription billing for nothing, so it must be cancelled first.
 */
export function stillBilling(sub: Subscription | null): boolean {
  return !!sub && sub.provider !== null && !isComplimentary(sub) && (sub.status === "active" || sub.status === "past_due" || sub.status === "on_hold");
}
