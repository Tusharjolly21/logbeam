import type { BillingInterval } from "./plans";
import type { ScheduledChange, Subscription, SubscriptionStatus } from "./subscription";

/** Persistence port. Postgres in production, in-memory in tests. */
export interface BillingStore {
  getSubscription(workspaceId: string): Promise<Subscription | null>;
  findByProviderSubscriptionId(provider: string, providerSubscriptionId: string): Promise<Subscription | null>;
  /** Creates the row only if the workspace has none. Returns false when one already existed. */
  insertIfAbsent(sub: Subscription): Promise<boolean>;
  /**
   * Upserts unless the stored row has a newer lastEventAt, so out-of-order webhooks cannot roll state back.
   * Returns false when the write was skipped as stale.
   */
  saveIfNewer(sub: Subscription): Promise<boolean>;
  /** Records a provider event id. Returns false when it was already recorded. */
  markEventProcessed(provider: string, eventId: string): Promise<boolean>;
}

/** Billable events per workspace in [from, to). Production counts from ClickHouse. */
export interface UsageSource {
  countEvents(workspaceId: string, from: Date, to: Date): Promise<number>;
}

export interface CheckoutRequest {
  workspaceId: string;
  planId: string;
  interval: BillingInterval;
  customerEmail: string;
  /** Where the provider sends the customer after paying. */
  returnUrl: string;
  /**
   * Free trial days for this checkout, 0 for none. The provider still takes the card at checkout and
   * charges it when the trial ends. Always sent, so the trial never depends on how the product was set up.
   */
  trialDays: number;
  /**
   * The buyer's IP address, so the provider charges them in their own currency and fills in their country for tax.
   * Left out when unknown: the provider then falls back to US dollars.
   */
  customerIpAddress?: string | null;
  /** The buyer's country (ISO alpha-2, from the request's location), for the provider's currency and tax. Optional. */
  customerCountry?: string | null;
  /**
   * The currency the buyer chose (lower-case ISO code), instead of the one their location gives. The caller checks
   * that it is one they may pay in. Left out: the provider decides.
   */
  currency?: string | null;
}

/** A provider webhook, verified and translated into LogBeam's terms. */
export type ProviderEvent =
  | {
      kind: "subscription";
      eventId: string;
      occurredAt: Date;
      /** From checkout metadata; null when the provider did not echo it back. */
      workspaceId: string | null;
      providerSubscriptionId: string;
      providerCustomerId: string | null;
      planId: string;
      interval: BillingInterval;
      status: Exclude<SubscriptionStatus, "trialing">;
      currentPeriodEnd: Date | null;
      /** When the subscription's free trial ends (its first charge), or null when it had no trial. */
      trialEndsAt: Date | null;
      /** True while a cancellation waits for the end of the period; the plan stays usable until then. */
      cancelAtPeriodEnd: boolean;
      /** A plan change the provider will apply later (a downgrade waits for the next renewal). */
      scheduledChange: ScheduledChange | null;
    }
  | { kind: "ignored"; eventId: string; type: string };

export type WebhookError = "invalid_signature" | "invalid_payload" | "unknown_product";
export type ParseResult = { ok: true; event: ProviderEvent } | { ok: false; error: WebhookError };

/**
 * When a plan change takes effect.
 * - now: at once, charging the prorated difference (upgrades: the customer gets the bigger limits right away).
 * - period_end: at the next renewal, charging nothing now (downgrades: the customer keeps what they paid for).
 * - trial: during the free trial, at once and charging nothing; the trial still ends on the same day and
 *   the card is then charged for the new plan.
 */
export type ChangeTiming = "now" | "period_end" | "trial";

export interface ChangePlanRequest {
  providerSubscriptionId: string;
  planId: string;
  interval: BillingInterval;
  timing: ChangeTiming;
}

/**
 * The provider answered that the request conflicts with the subscription's state (another change is
 * still being paid for, or the subscription is not active). The customer can retry later; nothing changed.
 */
export class ProviderConflictError extends Error {}

/**
 * The provider refused because the seller's account cannot take real payments yet (Dodo answers
 * MERCHANT_NOT_LIVE until it has finished reviewing the business). Nothing the buyer does fixes it.
 */
export class ProviderNotLiveError extends Error {}

/** Payment provider adapter (Polar or Dodo). The billing service depends on this, never on a vendor SDK. */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(req: CheckoutRequest): Promise<{ url: string }>;
  /**
   * Asks the provider to move the subscription to another plan. Resolves once the provider accepted the
   * request; the new state arrives later as a webhook, which is the only thing that changes stored state.
   * Replaces any change already scheduled. Throws ProviderConflictError on a state conflict.
   */
  changePlan(req: ChangePlanRequest): Promise<void>;
  /** Drops a scheduled plan change, so the subscription renews on its current plan. No-op when none is scheduled. */
  cancelScheduledChange(providerSubscriptionId: string): Promise<void>;
  /** Cancels at the end of the paid period (true) or takes that back (false). */
  setCancelAtPeriodEnd(providerSubscriptionId: string, cancel: boolean): Promise<void>;
  /** A short-lived link to the provider's portal, where the customer updates their card and downloads invoices. */
  createPortalSession(req: { providerCustomerId: string; returnUrl: string }): Promise<{ url: string }>;
  /** Verifies the signature over the raw body and parses the event. Must not trust the body before verifying. */
  parseWebhook(headers: Headers, rawBody: string): Promise<ParseResult>;
}
