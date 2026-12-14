import { DEFAULT_CATALOG, createFixedUsage, sign, type BillingStatus, type Subscription } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { canManageBilling, changeOutcome, changeOutcomeMessage, checkoutErrorMessage, parseCheckoutForm } from "./billing-actions-core";
import { appUrl, createBillingFromEnv, dodoConfigFromEnv, polarConfigFromEnv, providerFromEnv, retiredProvidersFromEnv, statsUsage, webhookResponse } from "./billing-core";
import { billingNotice, billingPageNotice, canChangeInPlace, choosingFirstPlan, daysLeft, formatPrice, parseInterval, planCards, planHeadline, suggestedPlanId, trialTerms, upcomingChange, usagePercent } from "./billing-view";
import { MemoryStats } from "./stats/memory";

const NOW = new Date("2026-12-04T10:00:00Z");
const DAY = 86_400_000;
const SECRET = `whsec_${Buffer.from("web-test-signing-key").toString("base64")}`;
const PRODUCTS = JSON.stringify(
  DEFAULT_CATALOG.plans.flatMap((p) => (["month", "year"] as const).map((interval) => ({ productId: `pdt_${p.id}_${interval}`, planId: p.id, interval }))),
);
const DODO_ENV = { DODO_API_KEY: "test_key", DODO_WEBHOOK_SECRET: SECRET, DODO_PRODUCTS: PRODUCTS };
const POLAR_PRODUCTS = PRODUCTS.replaceAll("pdt_", "prod-");
const POLAR_ENV = { POLAR_ACCESS_TOKEN: "polar_oat_test", POLAR_WEBHOOK_SECRET: SECRET, POLAR_PRODUCTS };
const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

function status(over: { sub?: Partial<Subscription> | null; used?: number; source?: BillingStatus["entitlement"]["source"]; trialOfferDays?: number } = {}): BillingStatus {
  const plan = DEFAULT_CATALOG.plans[1]!;
  const source = over.source ?? "paid";
  const limit = source === "none" ? 0 : plan.monthlyEvents;
  const used = over.used ?? 0;
  const level = used >= limit * 1.2 ? "blocked" : used >= limit ? "over" : used >= limit * 0.8 ? "warning" : "ok";
  const subscription: Subscription | null =
    over.sub === null
      ? null
      : {
          workspaceId: "w1", planId: plan.id, interval: "month", status: "active", provider: "dodo", providerSubscriptionId: "sub_1",
          providerCustomerId: "cus_1", trialEndsAt: null, currentPeriodEnd: new Date("2027-01-04T00:00:00Z"), cancelAtPeriodEnd: false,
          scheduledChange: null, lastEventAt: NOW, ...over.sub,
        };
  return {
    subscription,
    entitlement: { source, plan: source === "none" ? null : plan, monthlyEvents: limit, sites: 5, seats: 1, retentionMonths: 12 },
    usage: { used, limit, hardCap: Math.floor(limit * 1.2), level },
    period: { start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z") },
    trialOfferDays: over.trialOfferDays ?? 0,
  };
}

/** A card trial: Dodo subscription, card on file, first charge on trialEndsAt. */
const cardTrial = (days: number, sub: Partial<Subscription> = {}) =>
  status({ source: "trial", sub: { trialEndsAt: new Date(NOW.getTime() + days * DAY), currentPeriodEnd: new Date(NOW.getTime() + days * DAY), ...sub } });

describe("dodoConfigFromEnv", () => {
  it("is null on self-hosted builds and complete on Cloud", () => {
    expect(dodoConfigFromEnv({})).toBeNull();
    expect(dodoConfigFromEnv(DODO_ENV)).toMatchObject({ mode: "test", apiKey: "test_key" });
    expect(dodoConfigFromEnv({ ...DODO_ENV, DODO_MODE: "live" })?.mode).toBe("live");
  });
  it("fails fast on partial or bad config", () => {
    expect(() => dodoConfigFromEnv({ DODO_API_KEY: "k" })).toThrow(/missing DODO_WEBHOOK_SECRET, DODO_PRODUCTS/);
    expect(() => dodoConfigFromEnv({ ...DODO_ENV, DODO_MODE: "prod" })).toThrow(/DODO_MODE/);
  });
});

describe("polarConfigFromEnv", () => {
  it("is null without Polar variables, sandbox by default, production when asked", () => {
    expect(polarConfigFromEnv({})).toBeNull();
    expect(polarConfigFromEnv(POLAR_ENV)).toMatchObject({ mode: "sandbox", accessToken: "polar_oat_test" });
    expect(polarConfigFromEnv({ ...POLAR_ENV, POLAR_MODE: "production" })?.mode).toBe("production");
  });
  it("fails fast on partial or bad config", () => {
    expect(() => polarConfigFromEnv({ POLAR_ACCESS_TOKEN: "t" })).toThrow(/missing POLAR_WEBHOOK_SECRET, POLAR_PRODUCTS/);
    expect(() => polarConfigFromEnv({ ...POLAR_ENV, POLAR_MODE: "live" })).toThrow(/POLAR_MODE/);
  });
});

describe("providerFromEnv", () => {
  it("picks whichever provider is configured, or none", () => {
    expect(providerFromEnv({})).toBeNull();
    expect(providerFromEnv(POLAR_ENV)?.name).toBe("polar");
    expect(providerFromEnv(DODO_ENV)?.name).toBe("dodo");
  });
  it("needs BILLING_PROVIDER to choose when both are configured, and checks the choice is complete", () => {
    expect(() => providerFromEnv({ ...POLAR_ENV, ...DODO_ENV })).toThrow(/set BILLING_PROVIDER/);
    expect(providerFromEnv({ ...POLAR_ENV, ...DODO_ENV, BILLING_PROVIDER: "dodo" })?.name).toBe("dodo");
    expect(providerFromEnv({ ...POLAR_ENV, ...DODO_ENV, BILLING_PROVIDER: "polar" })?.name).toBe("polar");
    expect(() => providerFromEnv({ ...DODO_ENV, BILLING_PROVIDER: "polar" })).toThrow(/POLAR_ACCESS_TOKEN/);
    expect(() => providerFromEnv({ BILLING_PROVIDER: "stripe" })).toThrow(/BILLING_PROVIDER must be/);
  });
});

describe("createBillingFromEnv", () => {
  it("sells through Polar when Polar is configured, and refuses to boot when a plan has no Polar product", () => {
    expect(createBillingFromEnv(POLAR_ENV, { usage: createFixedUsage() })).toMatchObject({ enabled: true, provider: "polar" });
    const partial = JSON.stringify([{ productId: "p", planId: "300k", interval: "month" }]);
    expect(() => createBillingFromEnv({ ...POLAR_ENV, POLAR_PRODUCTS: partial }, { usage: createFixedUsage() })).toThrow(/POLAR_PRODUCTS has no product for 300k:year/);
  });
  it("applies a signed Polar webhook end to end", async () => {
    const { service } = createBillingFromEnv(POLAR_ENV, { usage: createFixedUsage() });
    const now = new Date().toISOString();
    const body = JSON.stringify({
      type: "subscription.created",
      timestamp: now,
      data: { id: "sub-1", status: "trialing", product_id: "prod-2m_year", customer_id: "cus-1", metadata: { workspace_id: "w1" }, created_at: now, modified_at: now, trial_end: "2099-01-01T00:00:00Z", current_period_end: "2099-01-01T00:00:00Z", cancel_at_period_end: false },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const h = new Headers({ "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${await sign(SECRET, "msg_1", ts, body)}` });
    expect(webhookResponse(await service.handleWebhook(h, body))).toEqual({ status: 200, body: { outcome: "applied" } });
    expect((await service.getStatus("w1")).entitlement).toMatchObject({ source: "trial", monthlyEvents: 2_000_000 });
  });

  it("is disabled without Dodo and enabled with it", () => {
    expect(createBillingFromEnv({}, { usage: createFixedUsage() }).enabled).toBe(false);
    expect(createBillingFromEnv(DODO_ENV, { usage: createFixedUsage() }).enabled).toBe(true);
  });
  it("refuses to boot when a plan has no Dodo product", () => {
    const partial = JSON.stringify([{ productId: "p", planId: "300k", interval: "month" }]);
    expect(() => createBillingFromEnv({ ...DODO_ENV, DODO_PRODUCTS: partial }, { usage: createFixedUsage() })).toThrow(/no product for 300k:year, 1m:month/);
  });
  it("applies a signed webhook end to end and maps it to HTTP", async () => {
    const { service } = createBillingFromEnv(DODO_ENV, { usage: createFixedUsage() });
    const body = JSON.stringify({
      type: "subscription.active",
      timestamp: new Date().toISOString(),
      data: { subscription_id: "sub_1", status: "active", product_id: "pdt_2m_year", customer: { customer_id: "cus_1" }, metadata: { workspace_id: "w1" }, next_billing_date: "2027-12-04T00:00:00Z" },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const h = new Headers({ "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${await sign(SECRET, "msg_1", ts, body)}` });
    expect(webhookResponse(await service.handleWebhook(h, body))).toEqual({ status: 200, body: { outcome: "applied" } });
    expect((await service.getStatus("w1")).entitlement).toMatchObject({ source: "paid", monthlyEvents: 2_000_000 });
    expect(webhookResponse(await service.handleWebhook(new Headers(), body)).status).toBe(401);
  });
});

describe("moving sales between providers", () => {
  const POLAR_SECRET = `whsec_${Buffer.from("web-test-polar-key").toString("base64")}`;
  const BOTH = { ...DODO_ENV, ...POLAR_ENV, POLAR_WEBHOOK_SECRET: POLAR_SECRET };
  const signed = async (secret: string, body: string) => {
    const ts = String(Math.floor(Date.now() / 1000));
    return new Headers({ "webhook-id": `msg_${ts}_${body.length}`, "webhook-timestamp": ts, "webhook-signature": `v1,${await sign(secret, `msg_${ts}_${body.length}`, ts, body)}` });
  };

  it("sells through the chosen provider and keeps the other one serving the plans it already sold", () => {
    expect(retiredProvidersFromEnv(BOTH, providerFromEnv({ ...BOTH, BILLING_PROVIDER: "dodo" })).map((r) => r.name)).toEqual(["polar"]);
    expect(retiredProvidersFromEnv(BOTH, providerFromEnv({ ...BOTH, BILLING_PROVIDER: "polar" })).map((r) => r.name)).toEqual(["dodo"]);
    expect(retiredProvidersFromEnv(DODO_ENV, providerFromEnv(DODO_ENV))).toEqual([]);
    expect(createBillingFromEnv({ ...BOTH, BILLING_PROVIDER: "dodo" }, { usage: createFixedUsage() })).toMatchObject({ provider: "dodo", retired: ["polar"] });
  });

  it("does not need a retired provider to have a product for every plan", () => {
    const fewer = JSON.stringify([{ productId: "prod-1m_month", planId: "1m", interval: "month" }]);
    expect(createBillingFromEnv({ ...BOTH, POLAR_PRODUCTS: fewer, BILLING_PROVIDER: "dodo" }, { usage: createFixedUsage() }).retired).toEqual(["polar"]);
  });

  it("applies webhooks from both through the one billing webhook address", async () => {
    const { service } = createBillingFromEnv({ ...BOTH, BILLING_PROVIDER: "dodo" }, { usage: createFixedUsage() });
    const now = new Date().toISOString();
    const polar = JSON.stringify({
      type: "subscription.updated",
      timestamp: now,
      data: { id: "sub-1", status: "active", product_id: "prod-2m_year", customer_id: "cus-1", metadata: { workspace_id: "w1" }, created_at: now, modified_at: now, current_period_end: "2099-01-01T00:00:00Z", cancel_at_period_end: false },
    });
    expect(webhookResponse(await service.handleWebhook(await signed(POLAR_SECRET, polar), polar))).toEqual({ status: 200, body: { outcome: "applied" } });
    expect(await service.getSubscription("w1")).toMatchObject({ provider: "polar", planId: "2m" });

    const dodo = JSON.stringify({
      type: "subscription.active",
      timestamp: now,
      data: { subscription_id: "sub_2", status: "active", product_id: "pdt_1m_month", customer: { customer_id: "cus_2" }, metadata: { workspace_id: "w2" }, next_billing_date: "2099-01-01T00:00:00Z" },
    });
    expect(webhookResponse(await service.handleWebhook(await signed(SECRET, dodo), dodo))).toEqual({ status: 200, body: { outcome: "applied" } });
    expect(await service.getSubscription("w2")).toMatchObject({ provider: "dodo", planId: "1m" });
  });
});

describe("webhookResponse", () => {
  it("retries only when a retry could help", () => {
    expect(webhookResponse({ ok: true, value: "unmatched" }).status).toBe(200);
    expect(webhookResponse({ ok: false, error: "invalid_signature" }).status).toBe(401);
    expect(webhookResponse({ ok: false, error: "unknown_product" }).status).toBe(400);
    expect(webhookResponse({ ok: false, error: "invalid_payload" }).status).toBe(400);
    expect(webhookResponse({ ok: false, error: "billing_disabled" }).status).toBe(404);
  });
});

describe("statsUsage", () => {
  it("sums page views over the workspace's sites in the period", async () => {
    const ev = (site: string, ts: string, id: string) => ({ event_id: id, site_id: site, ts, type: "pageview" as const, name: "page_view", host: "x.com", path: "/", referrer: "", utm: {}, country: "", device: "", browser: "", os: "", visitor_id: "v", props: "{}" });
    const stats = new MemoryStats([ev("s1", "2026-12-02T00:00:00Z", "a"), ev("s2", "2026-12-03T00:00:00Z", "b"), ev("s1", "2026-11-30T00:00:00Z", "c")]);
    const usage = statsUsage(stats, async () => ["s1", "s2"]);
    expect(await usage.countEvents("w1", new Date("2026-12-01T00:00:00Z"), new Date("2027-01-01T00:00:00Z"))).toBe(2);
  });
});

describe("appUrl", () => {
  it("prefers LOGBEAM_APP_URL, requires it in production, and falls back to the host in development", () => {
    expect(appUrl({ LOGBEAM_APP_URL: "https://app.logbeam.io/" }, headers({ host: "evil.example" }))).toBe("https://app.logbeam.io");
    expect(() => appUrl({ NODE_ENV: "production" }, headers({ host: "evil.example" }))).toThrow(/LOGBEAM_APP_URL/);
    expect(appUrl({}, headers({ host: "localhost:3000" }))).toBe("http://localhost:3000");
    expect(appUrl({}, headers({ host: "dev.example", "x-forwarded-proto": "https" }))).toBe("https://dev.example");
  });
});

describe("billing actions core", () => {
  it("lets only owners and admins buy", () => {
    expect([canManageBilling("owner"), canManageBilling("admin"), canManageBilling("viewer")]).toEqual([true, true, false]);
  });
  it("parses the checkout form strictly", () => {
    const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
    expect(parseCheckoutForm(form({ planId: "1m", interval: "year" }))).toEqual({ planId: "1m", interval: "year" });
    expect(parseCheckoutForm(form({ planId: "1m", interval: "week" }))).toBeNull();
    expect(parseCheckoutForm(form({ planId: "../x", interval: "month" }))).toBeNull();
  });
  it("maps only known error codes to messages", () => {
    expect(checkoutErrorMessage("forbidden")).toMatch(/owners and admins/);
    expect(checkoutErrorMessage("payments_not_live")).toMatch(/still switching on payments.*support@logbeam\.io/);
    expect(checkoutErrorMessage("<script>")).toBeNull();
    expect(checkoutErrorMessage("constructor")).toBeNull();
    expect(checkoutErrorMessage(undefined)).toBeNull();
    for (const code of ["not_subscribed", "payment_issue", "cancelling", "same_plan", "nothing_scheduled", "no_customer", "provider_conflict", "change_failed"]) {
      expect(checkoutErrorMessage(code)).toBeTruthy();
    }
  });
  it("names what a change the provider accepted did", () => {
    expect(changeOutcome({ timing: "now", effectiveAt: NOW }, false)).toBe("upgraded");
    expect(changeOutcome({ timing: "now", effectiveAt: NOW }, true)).toBe("kept");
    expect(changeOutcome({ timing: "period_end", effectiveAt: NOW }, false)).toBe("scheduled");
    expect(changeOutcome({ timing: "trial", effectiveAt: NOW }, false)).toBe("switched_in_trial");
    expect(changeOutcomeMessage("switched_in_trial")?.body).toMatch(/Nothing is charged/);
    expect(changeOutcomeMessage("scheduled")?.title).toBe("Plan change scheduled");
    expect(changeOutcomeMessage("toString")).toBeNull();
    expect(changeOutcomeMessage(undefined)).toBeNull();
  });
});

describe("billingNotice", () => {
  it("says nothing when all is well", () => {
    expect(billingNotice(status({ used: 100 }), NOW)).toBeNull();
  });
  it("escalates with usage: 80% info, 100% warning, 120% paused", () => {
    expect(billingNotice(status({ used: 850_000 }), NOW)).toMatchObject({ tone: "info", title: "85% of this month's events used" });
    expect(billingNotice(status({ used: 1_050_000 }), NOW)).toMatchObject({ tone: "warning", title: "You're over your plan" });
    const paused = billingNotice(status({ used: 1_200_000 }), NOW)!;
    expect(paused).toMatchObject({ tone: "critical", title: "Event collection is paused" });
    expect(paused.body).toContain("Jan 1, 2027");
  });
  it("explains why there is no plan", () => {
    expect(billingNotice(status({ source: "none", sub: { status: "trialing", provider: null } }), NOW)?.title).toBe("Your free trial has ended");
    expect(billingNotice(status({ source: "none", sub: { status: "on_hold" } }), NOW)?.title).toBe("Your payment did not go through");
    expect(billingNotice(status({ source: "none", sub: null }), NOW)?.title).toBe("No active plan");
  });
  it("invites a new workspace to start the card trial, and an old no-card trial to take it", () => {
    const fresh = billingNotice(status({ source: "none", sub: null, trialOfferDays: 14 }), NOW)!;
    expect(fresh).toMatchObject({ tone: "info", title: "Start your 14-day free trial", action: "Start free trial" });
    expect(fresh.body).toMatch(/add a card/);
    const lapsed = billingNotice(status({ source: "none", sub: { status: "trialing", provider: null }, trialOfferDays: 14 }), NOW)!;
    expect(lapsed).toMatchObject({ tone: "critical", title: "Your free trial has ended" });
    expect(lapsed.body).toContain("14-day free trial");
  });
  it("tells a card trial what it will be charged, or that a cancelled one will not be", () => {
    expect(billingNotice(cardTrial(10), NOW)).toBeNull();
    expect(billingNotice(cardTrial(2), NOW)).toEqual({
      tone: "info", title: "Your trial ends in 2 days", body: "Your card is charged $15/mo on Dec 6, 2026. Cancel before then to pay nothing.",
    });
    expect(billingNotice(cardTrial(10, { cancelAtPeriodEnd: true }), NOW)).toMatchObject({ title: "Your trial ends without a charge" });
  });
  it("warns on a failed renewal, a trial about to end, and a cancelled plan", () => {
    expect(billingNotice(status({ sub: { status: "past_due" } }), NOW)?.tone).toBe("warning");
    const trial = (days: number) => status({ source: "trial", sub: { status: "trialing", trialEndsAt: new Date(NOW.getTime() + days * DAY) } });
    expect(billingNotice(trial(5), NOW)).toBeNull();
    expect(billingNotice(trial(1), NOW)?.title).toBe("Your trial ends in 1 day");
    expect(billingNotice(status({ sub: { status: "cancelled" } }), NOW)?.body).toContain("Jan 4, 2027");
  });
});

describe("plan cards and formatting", () => {
  it("prices by interval and marks the current plan", () => {
    const month = planCards(DEFAULT_CATALOG, "month", status());
    expect(month.map((c) => c.price)).toEqual(["$9", "$15", "$29", "$49", "$79", "$149"]);
    expect(month.find((c) => c.current)?.plan.id).toBe("1m");
    const year = planCards(DEFAULT_CATALOG, "year", status());
    expect(year[0]).toMatchObject({ price: "$90", per: "/yr", note: "$7.50/mo billed yearly", current: false });
    // An old no-card trial has nothing to change in place: every plan is bought through checkout.
    expect(planCards(DEFAULT_CATALOG, "month", status({ source: "trial", sub: { status: "trialing", provider: null } })).some((c) => c.current)).toBe(false);
  });
  it("buys through checkout without a running subscription, and changes in place with one", () => {
    const trial = planCards(DEFAULT_CATALOG, "month", status({ source: "trial", sub: { status: "trialing", provider: null, providerSubscriptionId: null } }));
    expect(trial.map((c) => c.action)).toEqual(Array(6).fill("checkout"));
    expect(trial[1]).toMatchObject({ cta: "Choose 1M", hint: null });
    const paying = planCards(DEFAULT_CATALOG, "month", status());
    expect(paying.map((c) => c.action)).toEqual(["downgrade", null, "upgrade", "upgrade", "upgrade", "upgrade"]);
    expect(paying.map((c) => c.cta).slice(0, 3)).toEqual(["Switch to 300K at renewal", "Current plan", "Upgrade to 2M"]);
    // Yearly billing of the same tier is an upgrade.
    expect(planCards(DEFAULT_CATALOG, "year", status())[1]!.action).toBe("upgrade");
    // A plan cancelled and past its period is bought again through checkout.
    expect(planCards(DEFAULT_CATALOG, "month", status({ source: "none", sub: { status: "expired" } }))[0]!.action).toBe("checkout");
  });
  it("starts the free trial from checkout while the workspace still has it", () => {
    const cards = planCards(DEFAULT_CATALOG, "year", status({ source: "none", sub: null, trialOfferDays: 14 }), NOW);
    // The trial's terms are said once above the plans (trialTerms), not under every button.
    expect(cards[0]).toMatchObject({ action: "checkout", cta: "Start free trial", hint: null });
    expect(trialTerms(status({ source: "none", sub: null, trialOfferDays: 14 }), NOW)).toEqual({ days: 14, firstCharge: "Dec 18, 2026" });
    expect(trialTerms(status({ source: "none", sub: { status: "expired" } }), NOW)).toBeNull();
  });
  it("suggests the smallest plan that fits this month's pace, only to a workspace picking its first plan", () => {
    const fresh = (used: number) => status({ source: "none", sub: null, used, trialOfferDays: 14 });
    // Dec 4, 10:00: 3.4 of 31 days gone. 40K so far is ~360K by month end, past the 300K plan.
    expect(suggestedPlanId(DEFAULT_CATALOG, fresh(206), NOW)).toBe("300k");
    expect(suggestedPlanId(DEFAULT_CATALOG, fresh(40_000), NOW)).toBe("1m");
    expect(suggestedPlanId(DEFAULT_CATALOG, fresh(900_000_000), NOW)).toBe("20m");
    // A busy first hour counts as three days of traffic (~260K a month), not as 744 hours of it (18.6M).
    expect(suggestedPlanId(DEFAULT_CATALOG, fresh(25_000), new Date("2026-12-01T01:00:00Z"))).toBe("300k");
    expect(planCards(DEFAULT_CATALOG, "month", fresh(206), NOW).filter((c) => c.suggested).map((c) => c.plan.id)).toEqual(["300k"]);
    expect(planCards(DEFAULT_CATALOG, "month", status(), NOW).some((c) => c.suggested)).toBe(false);
  });
  it("switches plans during a card trial now, without a charge, and marks the trial's plan", () => {
    const cards = planCards(DEFAULT_CATALOG, "month", cardTrial(10), NOW);
    expect(cards.map((c) => c.action)).toEqual(["switch", null, "switch", "switch", "switch", "switch"]);
    expect(cards[2]).toMatchObject({ cta: "Switch to 2M", hint: "Starts now. Your trial still ends Dec 14, 2026, then $29/mo." });
    expect(cards[1]).toMatchObject({ current: true, cta: "Current plan" });
  });
  it("marks the downgrade waiting for the renewal and describes it", () => {
    const effectiveAt = new Date("2027-01-04T00:00:00Z");
    const s = status({ sub: { scheduledChange: { planId: "300k", interval: "month", effectiveAt } } });
    expect(planCards(DEFAULT_CATALOG, "month", s)[0]).toMatchObject({ scheduled: true, action: "downgrade", cta: "Starts Jan 4, 2027" });
    expect(upcomingChange(s, DEFAULT_CATALOG)).toBe("Changes to 300K events/month, billed monthly, on Jan 4, 2027.");
    expect(upcomingChange(status({ sub: { cancelAtPeriodEnd: true, scheduledChange: { planId: "300k", interval: "month", effectiveAt } } }), DEFAULT_CATALOG)).toBeNull();
    expect(upcomingChange(status(), DEFAULT_CATALOG)).toBeNull();
    expect(billingNotice(status({ sub: { cancelAtPeriodEnd: true } }), NOW)?.title).toBe("Your plan won't renew");
  });
  it("changes in place only while the provider still bills", () => {
    expect(canChangeInPlace(status())).toBe(true);
    expect(canChangeInPlace(status({ sub: { status: "past_due" } }))).toBe(true);
    expect(canChangeInPlace(status({ sub: { status: "cancelled" } }))).toBe(false);
    expect(canChangeInPlace(status({ sub: null }))).toBe(false);
    expect(canChangeInPlace(status({ sub: { provider: "logbeam", providerSubscriptionId: "comp_w1", providerCustomerId: null } }))).toBe(false);
  });
  it("formats prices, days and the meter", () => {
    expect(formatPrice(149_000)).toBe("$1,490");
    expect(formatPrice(750)).toBe("$7.50");
    expect(daysLeft(new Date(NOW.getTime() + 1), NOW)).toBe(1);
    expect(daysLeft(new Date(NOW.getTime() - DAY), NOW)).toBe(0);
    // The meter's track is the plan: it fills at 100% and never reads as full against a zero limit.
    expect([usagePercent(50, 100), usagePercent(999, 1000), usagePercent(500, 100), usagePercent(206, 0)]).toEqual([50, 99, 100, 0]);
    expect([parseInterval("year"), parseInterval("nope"), parseInterval(undefined)]).toEqual(["year", "month", "month"]);
  });
});

describe("Current plan headline", () => {
  it("shows a workspace without a plan a count and one next step, not a meter or an alarm", () => {
    const fresh = status({ source: "none", sub: null, used: 206, trialOfferDays: 14 });
    expect(choosingFirstPlan(fresh)).toBe(true);
    expect(planHeadline(fresh, NOW)).toEqual({ title: "No plan yet", detail: "Choose a plan below to get started." });
    // The trial pitch lives above the plans; the card doesn't repeat it as a notice.
    expect(billingPageNotice(fresh, NOW)).toBeNull();
    expect(billingNotice(fresh, NOW)?.title).toBe("Start your 14-day free trial");
  });
  it("explains a lapsed plan with the notice, not a second line", () => {
    const ended = status({ source: "none", sub: { status: "trialing", provider: null }, trialOfferDays: 14 });
    expect(choosingFirstPlan(ended)).toBe(false);
    expect(planHeadline(ended, NOW)).toEqual({ title: "No active plan", detail: null });
    expect(billingPageNotice(ended, NOW)).toMatchObject({ tone: "critical", title: "Your free trial has ended" });
  });
  it("names the plan, its price and what happens next", () => {
    expect(planHeadline(status(), NOW)).toEqual({ title: "1M events / month", detail: "$15/mo, billed monthly. Renews Jan 4, 2027." });
    expect(planHeadline(status({ sub: { cancelAtPeriodEnd: true } }), NOW).detail).toBe("Active until Jan 4, 2027, then it ends.");
    expect(planHeadline(cardTrial(10), NOW).detail).toBe("Free trial, 10 days left. Then $15/mo, first charged Dec 14, 2026.");
    expect(planHeadline(cardTrial(10, { cancelAtPeriodEnd: true }), NOW).detail).toBe("Free trial, ends Dec 14, 2026. Cancelled, so your card won't be charged.");
    expect(planHeadline(status({ sub: { provider: "logbeam", providerSubscriptionId: "comp_w1", providerCustomerId: null } }), NOW).detail).toBe(
      "Free from LogBeam. Nothing to pay, and it doesn't expire.",
    );
  });
  it("keeps only notices that need action inside the card", () => {
    expect(billingPageNotice(status({ used: 850_000 }), NOW)).toBeNull();
    expect(billingPageNotice(status({ sub: { cancelAtPeriodEnd: true } }), NOW)).toBeNull();
    expect(billingPageNotice(status({ used: 1_050_000 }), NOW)?.tone).toBe("warning");
    expect(billingPageNotice(status({ sub: { status: "past_due" } }), NOW)?.tone).toBe("warning");
  });
});
