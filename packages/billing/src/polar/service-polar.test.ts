import { describe, expect, it } from "vitest";
import { createFixedUsage, createMemoryBillingStore } from "../memory-store";
import { DEFAULT_CATALOG } from "../plans";
import { createBillingService } from "../service";
import { createPolarProvider } from "./provider";
import { NOW, PRODUCTS, SECRET, signedHeaders, subscriptionEvent } from "./test-fixtures";

const DAY = 86_400_000;
const at = (ms: number) => new Date(NOW.getTime() + ms).toISOString();

/** The billing service end to end with the Polar adapter: checkout, card trial, plan change, cancellation. */
function setup() {
  let t = NOW.getTime();
  const store = createMemoryBillingStore();
  const requests: { method: string; url: string; body: unknown }[] = [];
  const polar = createPolarProvider({
    accessToken: "polar_oat_test", webhookSecret: SECRET, mode: "sandbox", products: PRODUCTS, now: () => new Date(t),
    fetch: (async (url: string, init: RequestInit) => {
      requests.push({ method: init.method ?? "GET", url, body: init.body ? JSON.parse(init.body as string) : undefined });
      return new Response(JSON.stringify({ url: "https://buy.polar.sh/c_1" }), { status: 201 });
    }) as unknown as typeof fetch,
  });
  const billing = createBillingService({ store, catalog: DEFAULT_CATALOG, usage: createFixedUsage(), provider: polar, now: () => new Date(t) });
  const deliver = async (body: string, id: string) => billing.handleWebhook(await signedHeaders(body, { id, at: new Date(t) }), body);
  return { billing, store, requests, deliver, advance: (ms: number) => void (t += ms) };
}

/** What Polar sends when a card trial starts: a trialing subscription, first charge after 14 days. */
const trialing = (over: Record<string, unknown> = {}, type = "subscription.created") =>
  subscriptionEvent({ status: "trialing", created_at: NOW.toISOString(), modified_at: null, trial_start: NOW.toISOString(), trial_end: at(14 * DAY), current_period_end: at(14 * DAY), ...over }, type);

describe("billing with Polar", () => {
  it("runs a card trial, then counts as paid once Polar charges the card", async () => {
    const { billing, store, requests, deliver, advance } = setup();
    expect(await billing.startCheckout({ workspaceId: "w1", planId: "1m", interval: "month", customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing" }))
      .toEqual({ ok: true, value: { url: "https://buy.polar.sh/c_1", trialDays: 14 } });
    expect(requests[0]!.body).toMatchObject({ trial_interval_count: 14, metadata: { workspace_id: "w1" } });

    expect(await deliver(trialing(), "m1")).toEqual({ ok: true, value: "applied" });
    expect(await store.getSubscription("w1")).toMatchObject({ provider: "polar", providerSubscriptionId: "sub-1", providerCustomerId: "cus-1", status: "active" });
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "trial", monthlyEvents: 1_000_000 });
    expect((await billing.getStatus("w1")).trialOfferDays).toBe(0);

    advance(14 * DAY + 1000);
    await deliver(subscriptionEvent({ status: "active", modified_at: at(14 * DAY + 500), trial_end: at(14 * DAY), current_period_end: at(45 * DAY) }, "subscription.updated"), "m2");
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "paid" });
  });

  it("changes plan during the trial without a charge, then schedules a downgrade and drops it", async () => {
    const { billing, requests, deliver, advance } = setup();
    await deliver(trialing(), "m1");
    expect((await billing.changePlan({ workspaceId: "w1", planId: "1m", interval: "year" })).ok).toBe(true);
    expect(requests.at(-1)).toMatchObject({ method: "PATCH", body: { product_id: "prod-1m-year", proration_behavior: "prorate" } });

    // After the trial, on yearly billing: moving to monthly is a downgrade and waits for the renewal.
    advance(15 * DAY);
    await deliver(subscriptionEvent({ product_id: "prod-1m-year", modified_at: at(15 * DAY), current_period_end: at(380 * DAY) }, "subscription.updated"), "m2");
    expect(await billing.changePlan({ workspaceId: "w1", planId: "1m", interval: "month" })).toMatchObject({ ok: true, value: { timing: "period_end" } });
    expect(requests.at(-1)!.body).toEqual({ product_id: "prod-1m-month", proration_behavior: "next_period" });

    await deliver(subscriptionEvent({
      product_id: "prod-1m-year", modified_at: at(15 * DAY + 1000), current_period_end: at(380 * DAY),
      pending_update: { applies_at: at(380 * DAY), product_id: "prod-1m-month" },
    }, "subscription.updated"), "m3");
    expect(await billing.cancelScheduledChange("w1")).toEqual({ ok: true, value: null });
    expect(requests.at(-1)!.body).toEqual({ pending_update: null });
  });

  it("keeps access until a cancellation takes effect, then ends it", async () => {
    const { billing, deliver, advance } = setup();
    await deliver(subscriptionEvent({ modified_at: NOW.toISOString() }), "m1");
    expect((await billing.setCancelAtPeriodEnd("w1", true)).ok).toBe(true);
    await deliver(subscriptionEvent({ cancel_at_period_end: true, modified_at: at(1000) }, "subscription.canceled"), "m2");
    expect(await billing.getEntitlement("w1")).toMatchObject({ source: "paid" });

    advance(31 * DAY);
    await deliver(subscriptionEvent({ status: "canceled", cancel_at_period_end: true, ended_at: "2027-01-12T09:00:00Z", modified_at: at(31 * DAY) }, "subscription.revoked"), "m3");
    expect((await billing.getEntitlement("w1")).source).toBe("none");
  });

  it("never lets an older retried delivery roll state back", async () => {
    const { store, deliver } = setup();
    await deliver(subscriptionEvent({ status: "past_due", modified_at: at(2000) }, "subscription.past_due"), "m2");
    expect(await deliver(subscriptionEvent({ status: "active", modified_at: at(1000) }, "subscription.updated"), "m1")).toEqual({ ok: true, value: "stale" });
    expect((await store.getSubscription("w1"))?.status).toBe("past_due");
  });
});
