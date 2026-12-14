import { describe, expect, it } from "vitest";
import { createDodoProvider } from "./dodo/provider";
import { NOW, PRODUCTS, SECRET, signedHeaders, subscriptionEvent } from "./dodo/test-fixtures";
import { createFixedUsage, createMemoryBillingStore } from "./memory-store";
import { DEFAULT_CATALOG } from "./plans";
import { ProviderConflictError, ProviderNotLiveError, type ChangePlanRequest, type PaymentProvider } from "./ports";
import { createBillingService } from "./service";
import { complimentarySubscription } from "./subscription";

const DAY = 86_400_000;

function setup(opts: { provider?: PaymentProvider | null } = {}) {
  let t = NOW.getTime();
  const store = createMemoryBillingStore();
  const usage = createFixedUsage();
  const checkouts: unknown[] = [];
  const warnings: string[] = [];
  const dodo = createDodoProvider({
    apiKey: "test_key", webhookSecret: SECRET, mode: "test", products: PRODUCTS, now: () => new Date(t),
    fetch: (async (_u: string, init: RequestInit) => {
      checkouts.push(JSON.parse(init.body as string));
      return new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://pay.example/cks_1" }));
    }) as unknown as typeof fetch,
  });
  const provider = opts.provider === null ? undefined : (opts.provider ?? dodo);
  const billing = createBillingService({ store, catalog: DEFAULT_CATALOG, usage, provider, now: () => new Date(t), onWarning: (m) => warnings.push(m) });
  const deliver = async (body: string, id = "msg_1") => billing.handleWebhook(await signedHeaders(body, { id, at: new Date(t) }), body);
  return { billing, store, usage, checkouts, warnings, deliver, dodo, advance: (ms: number) => void (t += ms) };
}

const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

/** A no-card trial row from before card trials (Dec 2026). Nothing creates these any more; old rows keep working. */
const legacyTrial = (store: ReturnType<typeof createMemoryBillingStore>, days = 7) =>
  store.insertIfAbsent({
    workspaceId: "w1", planId: "300k", interval: "month", status: "trialing", provider: null, providerSubscriptionId: null,
    providerCustomerId: null, trialEndsAt: new Date(NOW.getTime() + days * DAY), currentPeriodEnd: null, cancelAtPeriodEnd: false,
    scheduledChange: null, lastEventAt: NOW,
  });

/** What Dodo sends when a card trial starts: an active subscription, nothing charged, first charge after 14 days. */
const trialStarted = (over: Record<string, unknown> = {}) =>
  subscriptionEvent({ created_at: NOW.toISOString(), trial_period_days: 14, next_billing_date: at(14 * DAY), ...over });

describe("card trial", () => {
  it("is offered once: before any subscription, never after one", async () => {
    const { billing, deliver } = setup();
    expect((await billing.getStatus("w1")).trialOfferDays).toBe(14);
    await deliver(trialStarted());
    expect((await billing.getStatus("w1")).trialOfferDays).toBe(0);
  });

  it("gives the chosen plan's limits until the first charge, then counts as paid", async () => {
    const { billing, deliver, store, advance } = setup();
    // No subscription: nothing to collect against until the customer starts the trial at checkout.
    expect((await billing.getStatus("w1")).entitlement.source).toBe("none");
    await deliver(trialStarted());
    expect(await store.getSubscription("w1")).toMatchObject({ status: "active", provider: "dodo", trialEndsAt: new Date(at(14 * DAY)) });
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "trial", monthlyEvents: 1_000_000 });
    advance(14 * DAY + 1000);
    // Dodo renews the subscription when it charges the card.
    await deliver(trialStarted({ next_billing_date: at(45 * DAY) }), "msg_2");
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "paid", monthlyEvents: 1_000_000 });
  });

  it("ends without a charge when cancelled during the trial", async () => {
    const { billing, deliver, advance } = setup();
    await deliver(trialStarted({ cancel_at_next_billing_date: true }));
    expect((await billing.getEntitlement("w1")).source).toBe("trial");
    advance(14 * DAY + 1000);
    await deliver(trialStarted({ status: "cancelled" }), "msg_2");
    expect((await billing.getStatus("w1")).entitlement.source).toBe("none");
  });

  it("is still offered to a workspace on an old no-card trial, which keeps working until it ends", async () => {
    const { billing, store, advance } = setup();
    await legacyTrial(store);
    const status = await billing.getStatus("w1");
    expect(status.entitlement).toMatchObject({ source: "trial", monthlyEvents: 300_000 });
    expect(status.trialOfferDays).toBe(14);
    advance(8 * DAY);
    const lapsed = await billing.getStatus("w1");
    expect(lapsed.entitlement.source).toBe("none");
    expect(lapsed.usage.level).toBe("blocked");
  });
});

describe("getEntitlement", () => {
  it("returns plan limits without counting usage", async () => {
    const { billing, deliver } = setup();
    expect((await billing.getEntitlement("w1")).source).toBe("none");
    await deliver(subscriptionEvent());
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "paid", sites: 5, monthlyEvents: 1_000_000 });
  });
});

describe("getRetentionMonths", () => {
  it("keeps everything before a plan and the last plan's months after it lapses", async () => {
    const { billing, store, advance } = setup();
    expect(await billing.getRetentionMonths("w1")).toBeNull();
    await legacyTrial(store);
    expect(await billing.getRetentionMonths("w1")).toBe(12);
    advance(30 * DAY);
    expect((await billing.getEntitlement("w1")).source).toBe("none");
    expect(await billing.getRetentionMonths("w1")).toBe(12);
  });
});

describe("getStatus", () => {
  it("reports usage against the entitlement for the current month", async () => {
    const { billing, usage, store } = setup();
    await legacyTrial(store);
    usage.set("w1", 250_000);
    const s = await billing.getStatus("w1");
    expect(s.usage).toEqual({ used: 250_000, limit: 300_000, hardCap: 360_000, level: "warning" });
    expect(s.period.start).toEqual(new Date("2026-12-01T00:00:00Z"));
  });
});

describe("startCheckout", () => {
  const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing" };

  it("returns the provider's checkout url, with the free trial on a first subscription", async () => {
    const { billing, checkouts } = setup();
    expect(await billing.startCheckout(req)).toEqual({ ok: true, value: { url: "https://pay.example/cks_1", trialDays: 14 } });
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0]).toMatchObject({ subscription_data: { trial_period_days: 14 } });
  });

  it("refuses unknown plans, self-hosted builds, and a second subscription, also during a trial", async () => {
    expect(await setup().billing.startCheckout({ ...req, planId: "free" })).toEqual({ ok: false, error: "unknown_plan" });
    expect(await setup({ provider: null }).billing.startCheckout(req)).toEqual({ ok: false, error: "billing_disabled" });
    const paid = setup();
    await paid.deliver(subscriptionEvent());
    expect(await paid.billing.startCheckout(req)).toEqual({ ok: false, error: "already_subscribed" });
    const trialing = setup();
    await trialing.deliver(trialStarted());
    expect(await trialing.billing.startCheckout(req)).toEqual({ ok: false, error: "already_subscribed" });
  });

  it("answers payments_not_live, with a warning, when the provider account cannot take real payments yet", async () => {
    const dodo = setup().dodo;
    const notLive: PaymentProvider = { ...dodo, name: "dodo", createCheckout: async () => { throw new ProviderNotLiveError("Dodo checkout failed with 403: MERCHANT_NOT_LIVE"); } };
    const { billing, warnings } = setup({ provider: notLive });
    expect(await billing.startCheckout(req)).toEqual({ ok: false, error: "payments_not_live" });
    expect(warnings).toEqual([expect.stringMatching(/cannot take live payments/)]);
  });

  it("still throws other provider failures, so the page shows that the provider couldn't be reached", async () => {
    const dodo = setup().dodo;
    const down: PaymentProvider = { ...dodo, name: "dodo", createCheckout: async () => { throw new Error("network down"); } };
    await expect(setup({ provider: down }).billing.startCheckout(req)).rejects.toThrow("network down");
  });

  it("lets a workspace buy again after its subscription has expired, without a second trial", async () => {
    const { billing, deliver, checkouts } = setup();
    await deliver(subscriptionEvent({ status: "expired" }));
    expect(await billing.startCheckout(req)).toEqual({ ok: true, value: { url: "https://pay.example/cks_1", trialDays: 0 } });
    expect(checkouts[0]).toMatchObject({ subscription_data: { trial_period_days: 0 } });
  });
});

describe("handleWebhook", () => {
  it("replaces an old no-card trial with the paid subscription", async () => {
    const { billing, deliver, store } = setup();
    await legacyTrial(store);
    expect(await deliver(subscriptionEvent())).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({
      status: "active", planId: "1m", provider: "dodo", providerSubscriptionId: "sub_1", providerCustomerId: "cus_1", trialEndsAt: null,
    });
    expect((await billing.getStatus("w1")).entitlement).toMatchObject({ source: "paid", monthlyEvents: 1_000_000 });
  });

  it("is idempotent for redelivered events", async () => {
    const { deliver, store } = setup();
    const body = subscriptionEvent();
    await deliver(body, "msg_1");
    expect(await deliver(body, "msg_1")).toEqual({ ok: true, value: "applied" });
    expect((await store.getSubscription("w1"))?.status).toBe("active");
    expect(await store.markEventProcessed("dodo", "msg_1")).toBe(false);
  });

  it("never lets an older event overwrite newer state", async () => {
    const { deliver, store } = setup();
    await deliver(subscriptionEvent({ status: "cancelled" }, "subscription.cancelled", at(60_000)), "msg_2");
    expect(await deliver(subscriptionEvent({}, "subscription.active", at(0)), "msg_1")).toEqual({ ok: true, value: "stale" });
    expect((await store.getSubscription("w1"))?.status).toBe("cancelled");
  });

  it("matches later events by subscription id when metadata is missing", async () => {
    const { deliver, store } = setup();
    await deliver(subscriptionEvent(), "msg_1");
    await deliver(subscriptionEvent({ status: "on_hold", metadata: {} }, "subscription.on_hold", at(1000)), "msg_2");
    expect((await store.getSubscription("w1"))?.status).toBe("on_hold");
  });

  it("does not let an old subscription's events clobber the one being paid for", async () => {
    const { deliver, store } = setup();
    await deliver(subscriptionEvent({ subscription_id: "sub_new" }), "msg_1");
    const r = await deliver(subscriptionEvent({ subscription_id: "sub_old", status: "expired" }, "subscription.expired", at(1000)), "msg_2");
    expect(r).toEqual({ ok: true, value: "superseded" });
    expect(await store.getSubscription("w1")).toMatchObject({ providerSubscriptionId: "sub_new", status: "active" });
  });

  it("keeps a complimentary plan when an older, cancelled subscription ends; a new paid one replaces it", async () => {
    const { deliver, store } = setup();
    await store.saveIfNewer(complimentarySubscription("w1", "20m", NOW));
    const ended = await deliver(subscriptionEvent({ subscription_id: "sub_old", status: "expired" }, "subscription.expired", at(1000)), "msg_1");
    expect(ended).toEqual({ ok: true, value: "superseded" });
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "logbeam", planId: "20m", status: "active" });
    // Buying a plan from it is a subscription someone pays for: it takes over.
    expect(await deliver(subscriptionEvent({ subscription_id: "sub_new" }, "subscription.active", at(2000)), "msg_2")).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "dodo", providerSubscriptionId: "sub_new" });
  });

  it("records but does not apply events it cannot tie to a workspace", async () => {
    const { deliver, warnings } = setup();
    expect(await deliver(subscriptionEvent({ metadata: {} }))).toEqual({ ok: true, value: "unmatched" });
    expect(warnings).toEqual(["billing webhook has no workspace"]);
  });

  it("ignores non-subscription events and rejects bad signatures", async () => {
    const { billing, deliver } = setup();
    const pay = JSON.stringify({ type: "payment.succeeded", timestamp: NOW.toISOString(), data: {} });
    expect(await deliver(pay)).toEqual({ ok: true, value: "ignored" });
    expect(await billing.handleWebhook(new Headers(), subscriptionEvent())).toEqual({ ok: false, error: "invalid_signature" });
  });

  it("is disabled without a provider", async () => {
    expect(await setup({ provider: null }).billing.handleWebhook(new Headers(), "{}")).toEqual({ ok: false, error: "billing_disabled" });
  });
});

describe("changing a running subscription", () => {
  /** A provider double that records requests; webhooks still go through the real Dodo parser. */
  function managed(opts: { conflict?: boolean } = {}) {
    let t = NOW.getTime();
    const store = createMemoryBillingStore();
    const products = [...PRODUCTS, { productId: "pdt_2m_month", planId: "2m", interval: "month" as const }, { productId: "pdt_300k_month", planId: "300k", interval: "month" as const }];
    const dodo = createDodoProvider({ apiKey: "k", webhookSecret: SECRET, mode: "test", products, now: () => new Date(t) });
    const requests: { op: string; arg: unknown }[] = [];
    const record = async (op: string, arg: unknown) => {
      if (opts.conflict) throw new ProviderConflictError("busy");
      requests.push({ op, arg });
    };
    const provider: PaymentProvider = {
      name: "dodo",
      createCheckout: dodo.createCheckout,
      parseWebhook: dodo.parseWebhook,
      changePlan: (r: ChangePlanRequest) => record("changePlan", r),
      cancelScheduledChange: (id) => record("cancelScheduledChange", id),
      setCancelAtPeriodEnd: (id, cancel) => record("setCancelAtPeriodEnd", { id, cancel }),
      async createPortalSession(r) {
        await record("portal", r);
        return { url: "https://portal.example/s_1" };
      },
    };
    const billing = createBillingService({ store, catalog: DEFAULT_CATALOG, usage: createFixedUsage(), provider, now: () => new Date(t) });
    let n = 0;
    const deliver = async (over: Record<string, unknown> = {}, type = "subscription.active") => {
      const body = subscriptionEvent(over, type, new Date(t).toISOString());
      return billing.handleWebhook(await signedHeaders(body, { id: `msg_${++n}`, at: new Date(t) }), body);
    };
    return { billing, store, requests, deliver, advance: (ms: number) => void (t += ms) };
  }
  const renews = new Date("2027-01-04T10:00:00Z");

  it("upgrades now and leaves stored state to the webhook that follows", async () => {
    const { billing, store, requests, deliver, advance } = managed();
    await deliver();
    const r = await billing.changePlan({ workspaceId: "w1", planId: "2m", interval: "month" });
    expect(r).toEqual({ ok: true, value: { timing: "now", effectiveAt: NOW } });
    expect(requests).toEqual([{ op: "changePlan", arg: { providerSubscriptionId: "sub_1", planId: "2m", interval: "month", timing: "now" } }]);
    expect((await store.getSubscription("w1"))?.planId).toBe("1m");
    advance(5000);
    await deliver({ product_id: "pdt_2m_month" }, "subscription.plan_changed");
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "paid", monthlyEvents: 2_000_000 });
  });

  it("schedules a downgrade for the renewal and shows it until it applies", async () => {
    const { billing, store, requests, deliver, advance } = managed();
    await deliver();
    expect(await billing.changePlan({ workspaceId: "w1", planId: "300k", interval: "month" })).toEqual({ ok: true, value: { timing: "period_end", effectiveAt: renews } });
    expect(requests[0]!.arg).toMatchObject({ planId: "300k", timing: "period_end" });
    advance(1000);
    await deliver({ scheduled_change: { product_id: "pdt_300k_month", effective_at: renews.toISOString() } }, "subscription.updated");
    expect(await store.getSubscription("w1")).toMatchObject({ planId: "1m", scheduledChange: { planId: "300k", interval: "month", effectiveAt: renews } });
    // Limits stay on the plan already paid for.
    expect((await billing.getEntitlement("w1")).monthlyEvents).toBe(1_000_000);
  });

  it("choosing the current plan while a downgrade waits keeps the current plan", async () => {
    const { billing, requests, deliver } = managed();
    await deliver({ scheduled_change: { product_id: "pdt_300k_month", effective_at: renews.toISOString() } });
    expect((await billing.changePlan({ workspaceId: "w1", planId: "1m", interval: "month" })).ok).toBe(true);
    expect(requests).toEqual([{ op: "cancelScheduledChange", arg: "sub_1" }]);
    expect(await billing.cancelScheduledChange("w1")).toEqual({ ok: true, value: null });
  });

  it("changes plan during a card trial at once, charging nothing", async () => {
    const { billing, requests, deliver } = managed();
    await deliver({ created_at: NOW.toISOString(), trial_period_days: 14, next_billing_date: at(14 * DAY) });
    for (const planId of ["2m", "300k"]) {
      expect(await billing.changePlan({ workspaceId: "w1", planId, interval: "month" })).toEqual({ ok: true, value: { timing: "trial", effectiveAt: NOW } });
    }
    expect(requests.map((r) => (r.arg as ChangePlanRequest).timing)).toEqual(["trial", "trial"]);
  });

  it("refuses changes that cannot apply", async () => {
    const { billing, store, deliver, advance } = managed();
    const change = (planId = "2m") => billing.changePlan({ workspaceId: "w1", planId, interval: "month" });
    expect(await change()).toEqual({ ok: false, error: "not_subscribed" });
    await legacyTrial(store);
    expect(await change()).toEqual({ ok: false, error: "not_subscribed" });
    await deliver();
    expect(await change("free")).toEqual({ ok: false, error: "unknown_plan" });
    expect(await change("1m")).toEqual({ ok: false, error: "same_plan" });
    expect(await billing.cancelScheduledChange("w1")).toEqual({ ok: false, error: "nothing_scheduled" });
    advance(1000);
    await deliver({ cancel_at_next_billing_date: true }, "subscription.updated");
    expect(await change()).toEqual({ ok: false, error: "cancelling" });
    advance(1000);
    await deliver({ status: "past_due" }, "subscription.past_due");
    expect(await change()).toEqual({ ok: false, error: "payment_issue" });
    advance(1000);
    await deliver({ status: "expired" }, "subscription.expired");
    expect(await change()).toEqual({ ok: false, error: "not_subscribed" });
  });

  it("turns a provider conflict into a typed error", async () => {
    const { billing, deliver } = managed({ conflict: true });
    await deliver();
    expect(await billing.changePlan({ workspaceId: "w1", planId: "2m", interval: "month" })).toEqual({ ok: false, error: "provider_conflict" });
    expect(await billing.setCancelAtPeriodEnd("w1", true)).toEqual({ ok: false, error: "provider_conflict" });
  });

  it("cancels at period end and resumes, skipping calls that would change nothing", async () => {
    const { billing, requests, deliver, advance } = managed();
    await deliver();
    expect(await billing.setCancelAtPeriodEnd("w1", true)).toEqual({ ok: true, value: { endsAt: renews } });
    advance(1000);
    await deliver({ cancel_at_next_billing_date: true }, "subscription.updated");
    expect(await billing.setCancelAtPeriodEnd("w1", true)).toEqual({ ok: true, value: { endsAt: renews } });
    expect(await billing.setCancelAtPeriodEnd("w1", false)).toEqual({ ok: true, value: { endsAt: null } });
    expect(requests).toEqual([
      { op: "setCancelAtPeriodEnd", arg: { id: "sub_1", cancel: true } },
      { op: "setCancelAtPeriodEnd", arg: { id: "sub_1", cancel: false } },
    ]);
    // A pending cancellation keeps the paid plan until the period ends.
    expect((await billing.getEntitlement("w1")).source).toBe("paid");
  });

  it("opens the portal for any customer the provider knows, including one whose card failed", async () => {
    const { billing, deliver } = managed();
    expect(await billing.openPortal("w1", "https://logbeam.io/billing")).toEqual({ ok: false, error: "no_customer" });
    await deliver({ status: "on_hold" }, "subscription.on_hold");
    expect(await billing.openPortal("w1", "https://logbeam.io/billing")).toEqual({ ok: true, value: { url: "https://portal.example/s_1" } });
  });

  it("is disabled without a provider", async () => {
    const { billing } = setup({ provider: null });
    expect(await billing.changePlan({ workspaceId: "w1", planId: "2m", interval: "month" })).toEqual({ ok: false, error: "billing_disabled" });
    expect(await billing.openPortal("w1", "https://x")).toEqual({ ok: false, error: "billing_disabled" });
  });
});
