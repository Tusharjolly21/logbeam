import { classifyPlanChange, findPlan, type BillingInterval, type PlanCatalog } from "./plans";
import { ProviderConflictError, ProviderNotLiveError, type BillingStore, type ChangeTiming, type ParseResult, type PaymentProvider, type UsageSource, type WebhookError } from "./ports";
import { inCardTrial, isComplimentary, resolveEntitlement, retentionMonthsFor, stillBilling, trialEligible, type Entitlement, type Subscription } from "./subscription";
import { evaluateUsage, usagePeriod, type LimitPolicy, type UsageReport } from "./usage";

export type Result<T, E extends string> = { ok: true; value: T } | { ok: false; error: E };

/** payments_not_live: the seller's provider account cannot take real payments yet (see ProviderNotLiveError). */
export type CheckoutError = "unknown_plan" | "already_subscribed" | "billing_disabled" | "payments_not_live";
/**
 * Why a change to a running subscription was refused.
 * - not_subscribed: no paid subscription to change (trial, lapsed or never paid): use checkout instead.
 * - payment_issue: a renewal failed; the card must be fixed in the portal first.
 * - cancelling: the plan is set to cancel; resume it before changing plans.
 * - same_plan: already on that plan and interval.
 * - provider_conflict: the provider refused for now (another change is still being paid for). Retry later.
 */
export type SubscriptionChangeError =
  | "billing_disabled"
  | "unknown_plan"
  | "not_subscribed"
  | "payment_issue"
  | "cancelling"
  | "same_plan"
  | "nothing_scheduled"
  | "no_customer"
  | "provider_conflict";

export interface PlanChangeAccepted {
  timing: ChangeTiming;
  /** When the new plan starts: now for upgrades and any change during a trial, the renewal date for downgrades. */
  effectiveAt: Date;
}

export type WebhookOutcome = "applied" | "stale" | "superseded" | "ignored" | "unmatched";

export interface BillingStatus {
  subscription: Subscription | null;
  entitlement: Entitlement;
  usage: UsageReport;
  period: { start: Date; end: Date };
  /** Free trial days a checkout from here would start with: the catalog's trial for a first subscription, else 0. */
  trialOfferDays: number;
}

export interface BillingDeps {
  store: BillingStore;
  catalog: PlanCatalog;
  usage: UsageSource;
  /** The provider that sells new plans. Omit on self-hosted builds: checkout and webhooks then answer billing_disabled. */
  provider?: PaymentProvider;
  /**
   * Providers that no longer sell new plans but still serve the subscriptions they sold: their webhooks, plan
   * changes, cancellations and portal links keep working after the switch to another provider. Each subscription
   * stays with the provider that sold it until it ends; its next checkout goes through `provider`.
   */
  retiredProviders?: readonly PaymentProvider[];
  policy?: LimitPolicy;
  now?: () => Date;
  /** Called for events that verified but could not be applied, so operators can see them. */
  onWarning?: (message: string, detail: Record<string, unknown>) => void;
}

export function createBillingService(deps: BillingDeps) {
  const { store, catalog, usage } = deps;
  const now = deps.now ?? (() => new Date());
  const warn = deps.onWarning ?? (() => {});

  async function getStatus(workspaceId: string): Promise<BillingStatus> {
    const at = now();
    const subscription = await store.getSubscription(workspaceId);
    const entitlement = resolveEntitlement(subscription, catalog, at);
    const period = usagePeriod(at);
    const used = await usage.countEvents(workspaceId, period.start, period.end);
    return { subscription, entitlement, usage: evaluateUsage(used, entitlement.monthlyEvents, deps.policy), period, trialOfferDays: trialOfferDays(subscription) };
  }

  const trialOfferDays = (sub: Subscription | null): number => (trialEligible(sub) ? catalog.trial.days : 0);

  /** Every configured provider, the selling one first: webhooks are tried in this order. */
  const allProviders: readonly PaymentProvider[] = deps.provider ? [deps.provider, ...(deps.retiredProviders ?? [])] : [];

  /** The provider that sold this subscription, if it is still configured. */
  const providerOf = (sub: Subscription | null): PaymentProvider | null =>
    (sub?.provider && allProviders.find((p) => p.name === sub.provider)) || null;

  type Changeable = { provider: PaymentProvider; sub: Subscription & { providerSubscriptionId: string } };

  /**
   * The workspace's running paid subscription, if it can be changed. Stored state is never written here:
   * the provider's webhook that follows each accepted request is what updates it, so a request that the
   * provider later reverses (a declined card) can never leave LogBeam showing a plan nobody paid for.
   */
  async function changeable(workspaceId: string): Promise<Result<Changeable, SubscriptionChangeError>> {
    if (!deps.provider) return { ok: false, error: "billing_disabled" };
    const sub = await store.getSubscription(workspaceId);
    const provider = providerOf(sub);
    if (!sub || !provider || !sub.providerSubscriptionId) return { ok: false, error: "not_subscribed" };
    if (sub.status === "past_due" || sub.status === "on_hold") return { ok: false, error: "payment_issue" };
    if (sub.status !== "active") return { ok: false, error: "not_subscribed" };
    return { ok: true, value: { provider, sub: { ...sub, providerSubscriptionId: sub.providerSubscriptionId } } };
  }

  /**
   * The first provider whose signing secret verifies the delivery, with what it parsed. Null when none does.
   * Secrets differ per provider, so at most one can verify a genuine delivery.
   */
  async function verifyWithAnyProvider(headers: Headers, rawBody: string): Promise<{ provider: PaymentProvider; parsed: ParseResult } | null> {
    for (const provider of allProviders) {
      const parsed = await provider.parseWebhook(headers, rawBody);
      if (parsed.ok || parsed.error !== "invalid_signature") return { provider, parsed };
    }
    return null;
  }

  /** Runs a provider call, turning a provider-side state conflict into a typed error. Other failures throw. */
  async function guarded<T>(fn: () => Promise<T>): Promise<Result<T, SubscriptionChangeError>> {
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      if (e instanceof ProviderConflictError) return { ok: false, error: "provider_conflict" };
      throw e;
    }
  }

  return {
    getStatus,

    /** The stored subscription, or null when the workspace never had one. One store read. */
    getSubscription(workspaceId: string): Promise<Subscription | null> {
      return store.getSubscription(workspaceId);
    },

    /** Limits only, without counting usage. Cheap: one store read. */
    async getEntitlement(workspaceId: string): Promise<Entitlement> {
      return resolveEntitlement(await store.getSubscription(workspaceId), catalog, now());
    },

    /** Months of events the workspace keeps, or null to keep everything. See retentionMonthsFor. */
    async getRetentionMonths(workspaceId: string): Promise<number | null> {
      return retentionMonthsFor(await store.getSubscription(workspaceId), catalog, now());
    },

    /**
     * Starts the provider's checkout for a plan. The customer always enters a card there. A workspace that never
     * had a subscription gets the free trial: nothing is charged until it ends, then the plan renews as paid.
     */
    async startCheckout(input: {
      workspaceId: string;
      planId: string;
      interval: BillingInterval;
      customerEmail: string;
      returnUrl: string;
      customerIpAddress?: string | null;
      customerCountry?: string | null;
      currency?: string | null;
    }): Promise<Result<{ url: string; trialDays: number }, CheckoutError>> {
      if (!deps.provider) return { ok: false, error: "billing_disabled" };
      if (!catalog.plans.some((p) => p.id === input.planId)) return { ok: false, error: "unknown_plan" };
      const sub = await store.getSubscription(input.workspaceId);
      // A workspace still paying (or in a card trial) must change plans, not buy a second subscription.
      if (stillBilling(sub)) return { ok: false, error: "already_subscribed" };
      const trialDays = trialOfferDays(sub);
      try {
        const { url } = await deps.provider.createCheckout({ ...input, trialDays });
        return { ok: true, value: { url, trialDays } };
      } catch (e) {
        if (!(e instanceof ProviderNotLiveError)) throw e;
        warn("checkout refused: the payment provider account cannot take live payments yet", { provider: deps.provider.name, reason: e.message });
        return { ok: false, error: "payments_not_live" };
      }
    },

    /**
     * Moves a paying workspace to another plan. Upgrades apply now with a prorated charge; downgrades wait
     * for the renewal, so the customer keeps the limits they already paid for. During a free trial any change
     * applies now and charges nothing: the trial ends on the same day, then the new plan is charged.
     * A new request replaces a change that was scheduled before.
     */
    async changePlan(input: { workspaceId: string; planId: string; interval: BillingInterval }): Promise<Result<PlanChangeAccepted, SubscriptionChangeError>> {
      if (!catalog.plans.some((p) => p.id === input.planId)) return { ok: false, error: "unknown_plan" };
      const found = await changeable(input.workspaceId);
      if (!found.ok) return found;
      const { provider, sub } = found.value;
      if (sub.cancelAtPeriodEnd) return { ok: false, error: "cancelling" };
      const kind = classifyPlanChange(catalog, sub, input);
      if (kind === "same") {
        if (!sub.scheduledChange) return { ok: false, error: "same_plan" };
        // Choosing the current plan again while a downgrade waits means "stay": drop the scheduled change.
        const dropped = await guarded(() => provider.cancelScheduledChange(sub.providerSubscriptionId));
        return dropped.ok ? { ok: true, value: { timing: "now", effectiveAt: now() } } : dropped;
      }
      // Only a known downgrade waits. Leaving a plan retired from the catalog (kind null) starts now.
      const timing: ChangeTiming = inCardTrial(sub, now()) ? "trial" : kind === "downgrade" && sub.currentPeriodEnd ? "period_end" : "now";
      const accepted = await guarded(() =>
        provider.changePlan({ providerSubscriptionId: sub.providerSubscriptionId, planId: input.planId, interval: input.interval, timing }),
      );
      if (!accepted.ok) return accepted;
      return { ok: true, value: { timing, effectiveAt: timing === "period_end" ? sub.currentPeriodEnd! : now() } };
    },

    /** Drops a downgrade that waits for the renewal, so the plan renews unchanged. */
    async cancelScheduledChange(workspaceId: string): Promise<Result<null, SubscriptionChangeError>> {
      const found = await changeable(workspaceId);
      if (!found.ok) return found;
      const { provider, sub } = found.value;
      if (!sub.scheduledChange) return { ok: false, error: "nothing_scheduled" };
      const r = await guarded(() => provider.cancelScheduledChange(sub.providerSubscriptionId));
      return r.ok ? { ok: true, value: null } : r;
    },

    /**
     * Cancels at the end of the paid period (cancel = true), or takes a pending cancellation back.
     * Access continues until currentPeriodEnd either way. Idempotent.
     */
    async setCancelAtPeriodEnd(workspaceId: string, cancel: boolean): Promise<Result<{ endsAt: Date | null }, SubscriptionChangeError>> {
      const found = await changeable(workspaceId);
      if (!found.ok) return found;
      const { provider, sub } = found.value;
      if (sub.cancelAtPeriodEnd !== cancel) {
        const r = await guarded(() => provider.setCancelAtPeriodEnd(sub.providerSubscriptionId, cancel));
        if (!r.ok) return r;
      }
      return { ok: true, value: { endsAt: cancel ? sub.currentPeriodEnd : null } };
    },

    /**
     * A link to the provider's customer portal (card, invoices, billing address). Works in any paid
     * state, including past_due and on_hold, because that is where a failed card gets fixed.
     */
    async openPortal(workspaceId: string, returnUrl: string): Promise<Result<{ url: string }, SubscriptionChangeError>> {
      if (!deps.provider) return { ok: false, error: "billing_disabled" };
      const sub = await store.getSubscription(workspaceId);
      // The portal of the provider that sold the subscription: that is where its card and invoices are.
      const provider = providerOf(sub);
      const customerId = provider ? sub!.providerCustomerId : null;
      if (!provider || !customerId) return { ok: false, error: "no_customer" };
      return guarded(() => provider.createPortalSession({ providerCustomerId: customerId, returnUrl }));
    },

    /**
     * Verifies and applies a provider webhook. Safe to call repeatedly with the same delivery:
     * state writes are ordered by event time and the event id is recorded.
     * Every configured provider posts to the same address; the one whose signing secret verifies the delivery
     * handles it (a retired provider still reports renewals and cancellations of the plans it sold).
     * Answer 2xx for any ok result, 401 for invalid_signature, 400 otherwise.
     */
    async handleWebhook(headers: Headers, rawBody: string): Promise<Result<WebhookOutcome, WebhookError | "billing_disabled">> {
      if (allProviders.length === 0) return { ok: false, error: "billing_disabled" };
      const verified = await verifyWithAnyProvider(headers, rawBody);
      if (!verified) return { ok: false, error: "invalid_signature" };
      const { provider, parsed } = verified;
      if (!parsed.ok) return parsed;
      const event = parsed.event;
      if (event.kind === "ignored") {
        await store.markEventProcessed(provider.name, event.eventId);
        return { ok: true, value: "ignored" };
      }

      const existing = await store.findByProviderSubscriptionId(provider.name, event.providerSubscriptionId);
      const workspaceId = existing?.workspaceId ?? event.workspaceId;
      if (!workspaceId) {
        warn("billing webhook has no workspace", { eventId: event.eventId, subscription: event.providerSubscriptionId });
        await store.markEventProcessed(provider.name, event.eventId);
        return { ok: true, value: "unmatched" };
      }
      if (!findPlan(catalog, event.planId)) {
        warn("billing webhook names a plan missing from the catalog", { eventId: event.eventId, planId: event.planId });
      }

      const previous = await store.getSubscription(workspaceId);
      // An event for an older provider subscription must not overwrite the one the workspace is paying for now.
      if (previous?.providerSubscriptionId && previous.providerSubscriptionId !== event.providerSubscriptionId && stillBilling(previous)) {
        await store.markEventProcessed(provider.name, event.eventId);
        return { ok: true, value: "superseded" };
      }
      const next: Subscription = {
        workspaceId,
        planId: event.planId,
        interval: event.interval,
        status: event.status,
        provider: provider.name,
        providerSubscriptionId: event.providerSubscriptionId,
        providerCustomerId: event.providerCustomerId ?? previous?.providerCustomerId ?? null,
        // The provider's own trial. An old no-card trial's end is not carried over: this subscription replaced it.
        trialEndsAt: event.trialEndsAt,
        currentPeriodEnd: event.currentPeriodEnd,
        cancelAtPeriodEnd: event.cancelAtPeriodEnd,
        scheduledChange: event.scheduledChange,
        lastEventAt: event.occurredAt,
      };
      // A complimentary plan is only replaced by a subscription someone pays for (a checkout from it), never by the
      // ending of an older, cancelled one: that would take the free plan away.
      if (isComplimentary(previous) && previous!.providerSubscriptionId !== event.providerSubscriptionId && !stillBilling(next)) {
        await store.markEventProcessed(provider.name, event.eventId);
        return { ok: true, value: "superseded" };
      }
      // Apply before recording the id, so a crash in between leads to a harmless re-apply rather than a lost event.
      const applied = await store.saveIfNewer(next);
      await store.markEventProcessed(provider.name, event.eventId);
      return { ok: true, value: applied ? "applied" : "stale" };
    },
  };
}

export type BillingService = ReturnType<typeof createBillingService>;
