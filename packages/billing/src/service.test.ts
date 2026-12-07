import { describe, expect, it } from "vitest";
import { createDodoProvider } from "./dodo/provider";
import { NOW, PRODUCTS, SECRET, signedHeaders, subscriptionEvent } from "./dodo/test-fixtures";
import { createFixedUsage, createMemoryBillingStore } from "./memory-store";
import { DEFAULT_CATALOG } from "./plans";
import type { PaymentProvider } from "./ports";
import { createBillingService } from "./service";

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
  return { billing, store, usage, checkouts, warnings, deliver, advance: (ms: number) => void (t += ms) };
}

const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

describe("trial", () => {
  it("starts once per workspace and lapses after 7 days", async () => {
    const { billing, advance } = setup();
    const first = await billing.startTrial("w1");
    expect(first).toMatchObject({ status: "trialing", planId: "300k", trialEndsAt: new Date(NOW.getTime() + 7 * DAY) });
    advance(DAY);
    expect((await billing.startTrial("w1")).trialEndsAt).toEqual(first.trialEndsAt);
    expect((await billing.getStatus("w1")).entitlement.source).toBe("trial");
    advance(7 * DAY);
    const lapsed = await billing.getStatus("w1");
    expect(lapsed.entitlement.source).toBe("none");
    expect(lapsed.usage.level).toBe("blocked");
  });
});

describe("getEntitlement", () => {
  it("returns plan limits without counting usage", async () => {
    const { billing } = setup();
    expect((await billing.getEntitlement("w1")).source).toBe("none");
    await billing.startTrial("w1");
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "trial", sites: 5, monthlyEvents: 300_000 });
  });
});

describe("getRetentionMonths", () => {
  it("keeps everything before a trial and the trial plan's months after it lapses", async () => {
    const { billing, advance } = setup();
    expect(await billing.getRetentionMonths("w1")).toBeNull();
    await billing.startTrial("w1");
    expect(await billing.getRetentionMonths("w1")).toBe(12);
    advance(30 * DAY);
    expect((await billing.getEntitlement("w1")).source).toBe("none");
    expect(await billing.getRetentionMonths("w1")).toBe(12);
  });
});

describe("getStatus", () => {
  it("reports usage against the entitlement for the current month", async () => {
    const { billing, usage } = setup();
    await billing.startTrial("w1");
    usage.set("w1", 250_000);
    const s = await billing.getStatus("w1");
    expect(s.usage).toEqual({ used: 250_000, limit: 300_000, hardCap: 360_000, level: "warning" });
    expect(s.period.start).toEqual(new Date("2026-12-01T00:00:00Z"));
  });
});

describe("startCheckout", () => {
  const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing" };

  it("returns the provider's checkout url", async () => {
    const { billing, checkouts } = setup();
    expect(await billing.startCheckout(req)).toEqual({ ok: true, value: { url: "https://pay.example/cks_1" } });
    expect(checkouts).toHaveLength(1);
  });

  it("refuses unknown plans, self-hosted builds, and a second subscription", async () => {
    expect(await setup().billing.startCheckout({ ...req, planId: "free" })).toEqual({ ok: false, error: "unknown_plan" });
    expect(await setup({ provider: null }).billing.startCheckout(req)).toEqual({ ok: false, error: "billing_disabled" });
    const { billing, deliver } = setup();
    await deliver(subscriptionEvent());
    expect(await billing.startCheckout(req)).toEqual({ ok: false, error: "already_subscribed" });
  });

  it("lets a workspace buy again after its subscription has expired", async () => {
    const { billing, deliver } = setup();
    await deliver(subscriptionEvent({ status: "expired" }));
    expect((await billing.startCheckout(req)).ok).toBe(true);
  });
});

describe("handleWebhook", () => {
  it("turns a trial into a paid subscription and keeps the trial end date", async () => {
    const { billing, deliver, store } = setup();
    const trial = await billing.startTrial("w1");
    expect(await deliver(subscriptionEvent())).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({
      status: "active", planId: "1m", provider: "dodo", providerSubscriptionId: "sub_1", providerCustomerId: "cus_1", trialEndsAt: trial.trialEndsAt,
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
