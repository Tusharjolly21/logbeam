import { describe, expect, it } from "vitest";
import { createDodoProvider } from "./dodo/provider";
import * as dodoFx from "./dodo/test-fixtures";
import { createFixedUsage, createMemoryBillingStore } from "./memory-store";
import { DEFAULT_CATALOG } from "./plans";
import { createPolarProvider } from "./polar/provider";
import * as polarFx from "./polar/test-fixtures";
import type { PaymentProvider } from "./ports";
import { createBillingService } from "./service";

type Call = { url: string; method: string; body: unknown };

/** A fetch double per provider, so each test can see which provider a request went to. */
function recorder(answer: unknown) {
  const calls: Call[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(init.body as string) : undefined });
    return new Response(JSON.stringify(answer), { status: 200 });
  }) as unknown as typeof globalThis.fetch;
  return { calls, fetch };
}

/**
 * Billing after moving sales from Polar to Dodo: Dodo sells every new plan, Polar keeps serving the subscriptions
 * it sold. Both post to the same webhook address.
 */
function setup(opts: { keepPolar?: boolean } = {}) {
  const now = () => polarFx.NOW;
  const store = createMemoryBillingStore();
  const dodoHttp = recorder({ session_id: "cks_1", checkout_url: "https://checkout.dodopayments.com/session/cks_1", link: "https://dodo.portal/s" });
  const polarHttp = recorder({ customer_portal_url: "https://polar.sh/logbeam/portal?token=t", url: "https://buy.polar.sh/c" });
  const dodo = createDodoProvider({ apiKey: "dodo_key", webhookSecret: dodoFx.SECRET, mode: "test", products: dodoFx.PRODUCTS, now, fetch: dodoHttp.fetch });
  const polar = createPolarProvider({ accessToken: "polar_oat", webhookSecret: polarFx.SECRET, mode: "sandbox", products: polarFx.PRODUCTS, now, fetch: polarHttp.fetch });
  const retiredProviders: PaymentProvider[] = opts.keepPolar === false ? [] : [polar];
  const billing = createBillingService({ store, catalog: DEFAULT_CATALOG, usage: createFixedUsage(), provider: dodo, retiredProviders, now });
  let n = 0;
  const fromPolar = async (over: Record<string, unknown> = {}, type = "subscription.active") => {
    const body = polarFx.subscriptionEvent(over, type);
    return billing.handleWebhook(await polarFx.signedHeaders(body, { id: `polar_${++n}` }), body);
  };
  const fromDodo = async (over: Record<string, unknown> = {}, type = "subscription.active") => {
    const body = dodoFx.subscriptionEvent(over, type, polarFx.NOW.toISOString());
    return billing.handleWebhook(await dodoFx.signedHeaders(body, { id: `dodo_${++n}`, at: polarFx.NOW }), body);
  };
  return { billing, store, dodoHttp, polarHttp, fromPolar, fromDodo };
}

const checkout = (workspaceId: string) => ({ workspaceId, planId: "1m", interval: "month" as const, customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing" });

describe("after moving sales from Polar to Dodo", () => {
  it("sells new plans through Dodo, and its webhooks apply as Dodo subscriptions", async () => {
    const { billing, store, dodoHttp, polarHttp, fromDodo } = setup();
    expect(await billing.startCheckout(checkout("w1"))).toMatchObject({ ok: true, value: { url: "https://checkout.dodopayments.com/session/cks_1", trialDays: 14 } });
    expect(dodoHttp.calls[0]!.url).toBe("https://test.dodopayments.com/checkouts");
    expect(polarHttp.calls).toEqual([]);
    expect(await fromDodo()).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "dodo", providerSubscriptionId: "sub_1" });
  });

  it("keeps a Polar subscriber on Polar: renewals, plan changes, cancelling and the portal all go to Polar", async () => {
    const { billing, store, dodoHttp, polarHttp, fromPolar } = setup();
    expect(await fromPolar()).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "polar", providerSubscriptionId: "sub-1", status: "active" });

    expect((await billing.changePlan({ workspaceId: "w1", planId: "1m", interval: "year" })).ok).toBe(true);
    expect(polarHttp.calls.at(-1)).toMatchObject({ method: "PATCH", body: { product_id: "prod-1m-year" } });
    expect((await billing.setCancelAtPeriodEnd("w1", true)).ok).toBe(true);
    expect(polarHttp.calls.at(-1)).toMatchObject({ method: "PATCH", body: { cancel_at_period_end: true } });
    expect((await billing.openPortal("w1", "https://logbeam.io/billing")).ok).toBe(true);
    expect(polarHttp.calls.at(-1)!.url).toContain("/customer-sessions");
    expect(dodoHttp.calls).toEqual([]);

    // Polar still reports what happens to it, through the same webhook address.
    expect(await fromPolar({ status: "canceled", cancel_at_period_end: true }, "subscription.updated")).toEqual({ ok: true, value: "applied" });
  });

  it("does not sell a running Polar subscriber a second plan through Dodo", async () => {
    const { billing, fromPolar } = setup();
    await fromPolar();
    expect(await billing.startCheckout(checkout("w1"))).toEqual({ ok: false, error: "already_subscribed" });
  });

  it("sends a former Polar customer to Dodo checkout without a second free trial", async () => {
    const { billing, fromPolar } = setup();
    await fromPolar({ status: "canceled", ended_at: polarFx.NOW.toISOString() }, "subscription.revoked");
    expect(await billing.startCheckout(checkout("w1"))).toMatchObject({ ok: true, value: { trialDays: 0 } });
  });

  it("refuses a delivery that neither provider signed", async () => {
    const { billing } = setup();
    const body = dodoFx.subscriptionEvent();
    const forged = await dodoFx.signedHeaders(body, { secret: `whsec_${Buffer.from("someone-else").toString("base64")}`, at: polarFx.NOW });
    expect(await billing.handleWebhook(forged, body)).toEqual({ ok: false, error: "invalid_signature" });
  });

  it("without Polar settings, a Polar subscription can no longer be changed from LogBeam", async () => {
    const { billing, store } = setup({ keepPolar: false });
    await store.insertIfAbsent({
      workspaceId: "w1", planId: "1m", interval: "month", status: "active", provider: "polar", providerSubscriptionId: "sub-1",
      providerCustomerId: "cus-1", trialEndsAt: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, scheduledChange: null, lastEventAt: polarFx.NOW,
    });
    expect(await billing.changePlan({ workspaceId: "w1", planId: "1m", interval: "year" })).toEqual({ ok: false, error: "not_subscribed" });
    expect(await billing.openPortal("w1", "https://logbeam.io/billing")).toEqual({ ok: false, error: "no_customer" });
  });
});
