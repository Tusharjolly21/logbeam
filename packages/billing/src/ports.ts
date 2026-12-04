import type { BillingInterval } from "./plans";
import type { Subscription, SubscriptionStatus } from "./subscription";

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
    }
  | { kind: "ignored"; eventId: string; type: string };

export type WebhookError = "invalid_signature" | "invalid_payload" | "unknown_product";
export type ParseResult = { ok: true; event: ProviderEvent } | { ok: false; error: WebhookError };

/** Payment provider adapter (Dodo today). The billing service depends on this, never on a vendor SDK. */
export interface PaymentProvider {
  readonly name: string;
  createCheckout(req: CheckoutRequest): Promise<{ url: string }>;
  /** Verifies the signature over the raw body and parses the event. Must not trust the body before verifying. */
  parseWebhook(headers: Headers, rawBody: string): Promise<ParseResult>;
}
