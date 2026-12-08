import { DEFAULT_CATALOG, createFixedUsage, sign, type BillingStatus, type Subscription } from "@logbeam/billing";
import { describe, expect, it } from "vitest";
import { canManageBilling, changeOutcome, changeOutcomeMessage, checkoutErrorMessage, parseCheckoutForm } from "./billing-actions-core";
import { appUrl, createBillingFromEnv, dodoConfigFromEnv, statsUsage, webhookResponse } from "./billing-core";
import { billingNotice, canChangeInPlace, daysLeft, formatPrice, parseInterval, planCards, upcomingChange, usagePercent } from "./billing-view";
import { MemoryStats } from "./stats/memory";

const NOW = new Date("2026-12-04T10:00:00Z");
const DAY = 86_400_000;
const SECRET = `whsec_${Buffer.from("web-test-signing-key").toString("base64")}`;
const PRODUCTS = JSON.stringify(
  DEFAULT_CATALOG.plans.flatMap((p) => (["month", "year"] as const).map((interval) => ({ productId: `pdt_${p.id}_${interval}`, planId: p.id, interval }))),
);
const DODO_ENV = { DODO_API_KEY: "test_key", DODO_WEBHOOK_SECRET: SECRET, DODO_PRODUCTS: PRODUCTS };
const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

function status(over: { sub?: Partial<Subscription> | null; used?: number; source?: BillingStatus["entitlement"]["source"] } = {}): BillingStatus {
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
  };
}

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

describe("createBillingFromEnv", () => {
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
    expect(planCards(DEFAULT_CATALOG, "month", status({ source: "trial" })).some((c) => c.current)).toBe(false);
  });
  it("buys through checkout without a running subscription, and changes in place with one", () => {
    const trial = planCards(DEFAULT_CATALOG, "month", status({ source: "trial", sub: { status: "trialing", provider: null, providerSubscriptionId: null } }));
    expect(trial.map((c) => c.action)).toEqual(Array(6).fill("checkout"));
    expect(trial[1]!.cta).toBe("Choose 1M");
    const paying = planCards(DEFAULT_CATALOG, "month", status());
    expect(paying.map((c) => c.action)).toEqual(["downgrade", null, "upgrade", "upgrade", "upgrade", "upgrade"]);
    expect(paying.map((c) => c.cta).slice(0, 3)).toEqual(["Switch to 300K at renewal", "Current plan", "Upgrade to 2M"]);
    // Yearly billing of the same tier is an upgrade.
    expect(planCards(DEFAULT_CATALOG, "year", status())[1]!.action).toBe("upgrade");
    // A plan cancelled and past its period is bought again through checkout.
    expect(planCards(DEFAULT_CATALOG, "month", status({ source: "none", sub: { status: "expired" } }))[0]!.action).toBe("checkout");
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
  });
  it("formats prices, days and the meter", () => {
    expect(formatPrice(149_000)).toBe("$1,490");
    expect(formatPrice(750)).toBe("$7.50");
    expect(daysLeft(new Date(NOW.getTime() + 1), NOW)).toBe(1);
    expect(daysLeft(new Date(NOW.getTime() - DAY), NOW)).toBe(0);
    expect([usagePercent(50, 100), usagePercent(500, 100), usagePercent(0, 0)]).toEqual([50, 120, 100]);
    expect([parseInterval("year"), parseInterval("nope"), parseInterval(undefined)]).toEqual(["year", "month", "month"]);
  });
});
