import { findPlan, type BillingInterval, type PlanCatalog } from "./plans";
import type { BillingStore, PaymentProvider, UsageSource, WebhookError } from "./ports";
import { resolveEntitlement, retentionMonthsFor, stillBilling, type Entitlement, type Subscription } from "./subscription";
import { evaluateUsage, usagePeriod, type LimitPolicy, type UsageReport } from "./usage";

const DAY_MS = 24 * 60 * 60 * 1000;

export type Result<T, E extends string> = { ok: true; value: T } | { ok: false; error: E };

export type CheckoutError = "unknown_plan" | "already_subscribed" | "billing_disabled";
export type WebhookOutcome = "applied" | "stale" | "superseded" | "ignored" | "unmatched";

export interface BillingStatus {
  subscription: Subscription | null;
  entitlement: Entitlement;
  usage: UsageReport;
  period: { start: Date; end: Date };
}

export interface BillingDeps {
  store: BillingStore;
  catalog: PlanCatalog;
  usage: UsageSource;
  /** Omit on self-hosted builds: checkout and webhooks then answer billing_disabled. */
  provider?: PaymentProvider;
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
    return { subscription, entitlement, usage: evaluateUsage(used, entitlement.monthlyEvents, deps.policy), period };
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

    /** Starts the no-card trial. Idempotent: a workspace gets one trial, ever. Call when the workspace is created. */
    async startTrial(workspaceId: string): Promise<Subscription> {
      const at = now();
      const trial: Subscription = {
        workspaceId,
        planId: catalog.trial.planId,
        interval: "month",
        status: "trialing",
        provider: null,
        providerSubscriptionId: null,
        providerCustomerId: null,
        trialEndsAt: new Date(at.getTime() + catalog.trial.days * DAY_MS),
        currentPeriodEnd: null,
        lastEventAt: at,
      };
      if (await store.insertIfAbsent(trial)) return trial;
      return (await store.getSubscription(workspaceId))!;
    },

    async startCheckout(input: {
      workspaceId: string;
      planId: string;
      interval: BillingInterval;
      customerEmail: string;
      returnUrl: string;
    }): Promise<Result<{ url: string }, CheckoutError>> {
      if (!deps.provider) return { ok: false, error: "billing_disabled" };
      if (!catalog.plans.some((p) => p.id === input.planId)) return { ok: false, error: "unknown_plan" };
      // A workspace still paying must change plans, not buy a second subscription.
      if (stillBilling(await store.getSubscription(input.workspaceId))) return { ok: false, error: "already_subscribed" };
      return { ok: true, value: await deps.provider.createCheckout(input) };
    },

    /**
     * Verifies and applies a provider webhook. Safe to call repeatedly with the same delivery:
     * state writes are ordered by event time and the event id is recorded.
     * Answer 2xx for any ok result, 401 for invalid_signature, 400 otherwise.
     */
    async handleWebhook(headers: Headers, rawBody: string): Promise<Result<WebhookOutcome, WebhookError | "billing_disabled">> {
      if (!deps.provider) return { ok: false, error: "billing_disabled" };
      const provider = deps.provider;
      const parsed = await provider.parseWebhook(headers, rawBody);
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
        trialEndsAt: previous?.trialEndsAt ?? null,
        currentPeriodEnd: event.currentPeriodEnd,
        lastEventAt: event.occurredAt,
      };
      // Apply before recording the id, so a crash in between leads to a harmless re-apply rather than a lost event.
      const applied = await store.saveIfNewer(next);
      await store.markEventProcessed(provider.name, event.eventId);
      return { ok: true, value: applied ? "applied" : "stale" };
    },
  };
}

export type BillingService = ReturnType<typeof createBillingService>;
