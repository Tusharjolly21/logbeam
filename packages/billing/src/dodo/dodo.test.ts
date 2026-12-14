import { describe, expect, it } from "vitest";
import { ProviderConflictError, ProviderNotLiveError } from "../ports";
import { createDodoProvider, DodoApiError, parseDodoProducts } from "./provider";
import { verifyWebhookSignature } from "./signature";
import { NOW, PRODUCTS, SECRET, signedHeaders, subscriptionEvent } from "./test-fixtures";

const provider = (fetchImpl?: typeof fetch) =>
  createDodoProvider({ apiKey: "test_key", webhookSecret: SECRET, mode: "test", products: PRODUCTS, now: () => NOW, fetch: fetchImpl });

describe("verifyWebhookSignature", () => {
  it("accepts a valid signature, including among several v1 entries", async () => {
    const h = await signedHeaders("{}");
    expect(await verifyWebhookSignature(SECRET, h, "{}", NOW)).toEqual({ ok: true, id: "msg_1" });
    h.set("webhook-signature", `v1,bogus ${h.get("webhook-signature")}`);
    expect((await verifyWebhookSignature(SECRET, h, "{}", NOW)).ok).toBe(true);
  });

  it("rejects a tampered body, another secret, missing headers and replays outside 5 minutes", async () => {
    const h = await signedHeaders("{}");
    expect(await verifyWebhookSignature(SECRET, h, '{"x":1}', NOW)).toEqual({ ok: false, reason: "mismatch" });
    const other = `whsec_${Buffer.from("another-key").toString("base64")}`;
    expect(await verifyWebhookSignature(other, h, "{}", NOW)).toEqual({ ok: false, reason: "mismatch" });
    expect(await verifyWebhookSignature(SECRET, new Headers(), "{}", NOW)).toEqual({ ok: false, reason: "missing_headers" });
    const late = new Date(NOW.getTime() + 6 * 60_000);
    expect(await verifyWebhookSignature(SECRET, h, "{}", late)).toEqual({ ok: false, reason: "too_old" });
    h.set("webhook-timestamp", "abc");
    expect(await verifyWebhookSignature(SECRET, h, "{}", NOW)).toEqual({ ok: false, reason: "bad_timestamp" });
  });

  it("ignores signature versions other than v1", async () => {
    const h = await signedHeaders("{}");
    h.set("webhook-signature", h.get("webhook-signature")!.replace("v1,", "v2,"));
    expect((await verifyWebhookSignature(SECRET, h, "{}", NOW)).ok).toBe(false);
  });
});

describe("Dodo provider: webhooks", () => {
  it("maps a subscription event to LogBeam terms", async () => {
    const body = subscriptionEvent();
    const r = await provider().parseWebhook(await signedHeaders(body), body);
    expect(r).toEqual({
      ok: true,
      event: {
        kind: "subscription", eventId: "msg_1", occurredAt: NOW, workspaceId: "w1", providerSubscriptionId: "sub_1",
        providerCustomerId: "cus_1", planId: "1m", interval: "month", status: "active",
        currentPeriodEnd: new Date("2027-01-04T10:00:00Z"), trialEndsAt: null, cancelAtPeriodEnd: false, scheduledChange: null,
      },
    });
  });

  it("reads the free trial's end from created_at plus trial_period_days", async () => {
    const body = subscriptionEvent({ created_at: "2026-12-04T09:00:00Z", trial_period_days: 14, next_billing_date: "2026-12-18T09:00:00Z" });
    const r = await provider().parseWebhook(await signedHeaders(body), body);
    expect(r.ok && r.event.kind === "subscription" && r.event.trialEndsAt).toEqual(new Date("2026-12-18T09:00:00Z"));
    for (const over of [{ trial_period_days: 0 }, { trial_period_days: 14, created_at: null }, { trial_period_days: "14", created_at: "2026-12-04T09:00:00Z" }]) {
      const b = subscriptionEvent(over);
      const parsed = await provider().parseWebhook(await signedHeaders(b), b);
      expect(parsed.ok && parsed.event.kind === "subscription" && parsed.event.trialEndsAt).toBeNull();
    }
  });

  it.each([
    ["past_due", "past_due"], ["on_hold", "on_hold"], ["paused", "on_hold"],
    ["cancelled", "cancelled"], ["expired", "expired"], ["failed", "expired"],
  ])("maps Dodo status %s to %s", async (dodo, ours) => {
    const body = subscriptionEvent({ status: dodo });
    const r = await provider().parseWebhook(await signedHeaders(body), body);
    expect(r.ok && r.event.kind === "subscription" && r.event.status).toBe(ours);
  });

  it("ignores payment events and pending subscriptions", async () => {
    const pay = JSON.stringify({ type: "payment.succeeded", timestamp: NOW.toISOString(), data: { payment_id: "pay_1" } });
    expect(await provider().parseWebhook(await signedHeaders(pay), pay)).toEqual({ ok: true, event: { kind: "ignored", eventId: "msg_1", type: "payment.succeeded" } });
    const pending = subscriptionEvent({ status: "pending" });
    const r = await provider().parseWebhook(await signedHeaders(pending), pending);
    expect(r.ok && r.event.kind).toBe("ignored");
  });

  it("refuses unsigned, malformed and unknown-product events", async () => {
    const body = subscriptionEvent();
    expect(await provider().parseWebhook(new Headers(), body)).toEqual({ ok: false, error: "invalid_signature" });
    expect(await provider().parseWebhook(await signedHeaders("nope"), "nope")).toEqual({ ok: false, error: "invalid_payload" });
    const noId = subscriptionEvent({ subscription_id: undefined });
    expect(await provider().parseWebhook(await signedHeaders(noId), noId)).toEqual({ ok: false, error: "invalid_payload" });
    const weird = subscriptionEvent({ status: "levitating" });
    expect(await provider().parseWebhook(await signedHeaders(weird), weird)).toEqual({ ok: false, error: "invalid_payload" });
    const unknown = subscriptionEvent({ product_id: "pdt_other" });
    expect(await provider().parseWebhook(await signedHeaders(unknown), unknown)).toEqual({ ok: false, error: "unknown_product" });
  });

  it("reads a pending cancellation and a scheduled plan change", async () => {
    const body = subscriptionEvent({
      cancel_at_next_billing_date: true,
      scheduled_change: { id: "sc_1", product_id: "pdt_1m_year", quantity: 1, effective_at: "2027-01-04T10:00:00Z", created_at: NOW.toISOString(), addons: [] },
    }, "subscription.updated");
    const r = await provider().parseWebhook(await signedHeaders(body), body);
    expect(r.ok && r.event.kind === "subscription" && r.event).toMatchObject({
      cancelAtPeriodEnd: true,
      scheduledChange: { planId: "1m", interval: "year", effectiveAt: new Date("2027-01-04T10:00:00Z") },
    });
  });

  it("drops a scheduled change to a product LogBeam does not sell, or without a date", async () => {
    for (const scheduled_change of [{ product_id: "pdt_other", effective_at: NOW.toISOString() }, { product_id: "pdt_1m_year" }, "soon"]) {
      const body = subscriptionEvent({ scheduled_change });
      const r = await provider().parseWebhook(await signedHeaders(body), body);
      expect(r.ok && r.event.kind === "subscription" && r.event.scheduledChange).toBeNull();
    }
  });

  it("allows a missing workspace id in metadata (the service matches by subscription id)", async () => {
    const body = subscriptionEvent({ metadata: {} });
    const r = await provider().parseWebhook(await signedHeaders(body), body);
    expect(r.ok && r.event.kind === "subscription" && r.event.workspaceId).toBeNull();
  });
});

describe("Dodo provider: checkout", () => {
  it("creates a checkout session for the plan's product with workspace metadata", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ session_id: "cks_1", checkout_url: "https://checkout.dodopayments.com/cks_1" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await provider(fake).createCheckout({ workspaceId: "w1", planId: "1m", interval: "year", customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing", trialDays: 14 });
    expect(r).toEqual({ url: "https://checkout.dodopayments.com/cks_1" });
    expect(calls[0]!.url).toBe("https://test.dodopayments.com/checkouts");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer test_key");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      product_cart: [{ product_id: "pdt_1m_year", quantity: 1 }],
      customer: { email: "ada@example.com" },
      return_url: "https://logbeam.io/billing",
      subscription_data: { trial_period_days: 14 },
      metadata: { workspace_id: "w1", plan_id: "1m", interval: "year" },
    });
  });

  it("sends trial_period_days 0 when the workspace already had its trial", async () => {
    let sent: Record<string, unknown> = {};
    const fake = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ checkout_url: "https://checkout.dodopayments.com/cks_2" }), { status: 200 });
    }) as unknown as typeof fetch;
    await provider(fake).createCheckout({ workspaceId: "w1", planId: "1m", interval: "month", customerEmail: "a@b.co", returnUrl: "https://x", trialDays: 0 });
    expect(sent.subscription_data).toEqual({ trial_period_days: 0 });
  });

  it("charges the local price in the currency LogBeam chose, from the buyer's country", async () => {
    let sent: Record<string, unknown> = {};
    const fake = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ checkout_url: "https://checkout.dodopayments.com/cks_3" }), { status: 200 });
    }) as unknown as typeof fetch;
    await provider(fake).createCheckout({ workspaceId: "w1", planId: "1m", interval: "month", customerEmail: "a@b.co", returnUrl: "https://x", trialDays: 14, currency: "inr", customerCountry: "IN" });
    expect(sent).toMatchObject({ billing_currency: "INR", billing_address: { country: "IN" }, feature_flags: { allow_currency_selection: false } });
  });

  it("puts Dodo's reason for a refused checkout in the error, for the server log", async () => {
    const refuse = (async () => new Response(JSON.stringify({ code: "NOT_VERIFIED", message: "Business is not verified" }), { status: 403 })) as unknown as typeof fetch;
    const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "a@b.co", returnUrl: "https://x", trialDays: 14 };
    await expect(provider(refuse).createCheckout(req)).rejects.toThrow("Dodo checkout failed with 403: NOT_VERIFIED: Business is not verified");
  });

  it("throws ProviderNotLiveError when Dodo has not turned on live payments for the business", async () => {
    const refuse = (async () => new Response(JSON.stringify({ code: "MERCHANT_NOT_LIVE", message: "Live payments not enabled for merchant" }), { status: 403 })) as unknown as typeof fetch;
    const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "a@b.co", returnUrl: "https://x", trialDays: 14 };
    const err = await provider(refuse).createCheckout(req).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderNotLiveError);
    expect((err as Error).message).toBe("Dodo checkout failed with 403: MERCHANT_NOT_LIVE: Live payments not enabled for merchant");
  });

  it("throws on API errors, responses without a url, and unconfigured plans", async () => {
    const status = (s: number, body = "{}") => (async () => new Response(body, { status: s })) as unknown as typeof fetch;
    const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "a@b.co", returnUrl: "https://x", trialDays: 14 };
    await expect(provider(status(401)).createCheckout(req)).rejects.toThrow(/401/);
    await expect(provider(status(200)).createCheckout(req)).rejects.toThrow(/checkout_url/);
    await expect(provider(status(200)).createCheckout({ ...req, planId: "20m" })).rejects.toThrow(/no Dodo product/);
  });
});

describe("Dodo provider: managing a subscription", () => {
  type Call = { url: string; method: string; body: unknown };
  const recorder = (status = 200, body: unknown = {}) => {
    const calls: Call[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method ?? "GET", body: init.body === undefined ? undefined : JSON.parse(init.body as string) });
      return new Response(status === 204 ? null : JSON.stringify(body), { status });
    }) as unknown as typeof fetch;
    return { calls, p: provider(fake) };
  };

  it("upgrades now with a prorated charge and keeps the plan if the card is declined", async () => {
    const { calls, p } = recorder();
    await p.changePlan({ providerSubscriptionId: "sub/1", planId: "1m", interval: "year", timing: "now" });
    expect(calls).toEqual([{
      url: "https://test.dodopayments.com/subscriptions/sub%2F1/change-plan",
      method: "POST",
      body: {
        product_id: "pdt_1m_year", quantity: 1, proration_billing_mode: "prorated_immediately", effective_at: "immediately",
        on_payment_failure: "prevent_change", cancel_scheduled_change_plan: true,
      },
    }]);
  });

  it("schedules a downgrade for the renewal", async () => {
    const { calls, p } = recorder();
    await p.changePlan({ providerSubscriptionId: "sub_1", planId: "1m", interval: "month", timing: "period_end" });
    expect(calls[0]!.body).toMatchObject({ product_id: "pdt_1m_month", proration_billing_mode: "full_immediately", effective_at: "next_billing_date" });
  });

  it("changes plan during a trial now, charging nothing and keeping the trial end", async () => {
    const { calls, p } = recorder();
    await p.changePlan({ providerSubscriptionId: "sub_1", planId: "1m", interval: "year", timing: "trial" });
    expect(calls[0]!.body).toMatchObject({ product_id: "pdt_1m_year", proration_billing_mode: "prorated_immediately_keep_cycle", effective_at: "immediately" });
  });

  it("reports 409 and 422 as conflicts and other failures as API errors", async () => {
    const req = { providerSubscriptionId: "sub_1", planId: "1m", interval: "month" as const, timing: "now" as const };
    await expect(recorder(409).p.changePlan(req)).rejects.toBeInstanceOf(ProviderConflictError);
    await expect(recorder(422).p.setCancelAtPeriodEnd("sub_1", true)).rejects.toBeInstanceOf(ProviderConflictError);
    await expect(recorder(500).p.changePlan(req)).rejects.toBeInstanceOf(DodoApiError);
    await expect(recorder().p.changePlan({ ...req, planId: "20m" })).rejects.toThrow(/no Dodo product/);
  });

  it("cancels a scheduled change, treating 'nothing scheduled' as done", async () => {
    const ok = recorder(204);
    await ok.p.cancelScheduledChange("sub_1");
    expect(ok.calls).toEqual([{ url: "https://test.dodopayments.com/subscriptions/sub_1/change-plan/scheduled", method: "DELETE", body: undefined }]);
    await expect(recorder(404).p.cancelScheduledChange("sub_1")).resolves.toBeUndefined();
    await expect(recorder(500).p.cancelScheduledChange("sub_1")).rejects.toBeInstanceOf(DodoApiError);
  });

  it("cancels at period end and resumes", async () => {
    const { calls, p } = recorder();
    await p.setCancelAtPeriodEnd("sub_1", true);
    await p.setCancelAtPeriodEnd("sub_1", false);
    expect(calls.map((c) => [c.method, c.url, c.body])).toEqual([
      ["PATCH", "https://test.dodopayments.com/subscriptions/sub_1", { cancel_at_next_billing_date: true }],
      ["PATCH", "https://test.dodopayments.com/subscriptions/sub_1", { cancel_at_next_billing_date: false }],
    ]);
  });

  it("opens a customer portal session that returns to LogBeam", async () => {
    const { calls, p } = recorder(200, { link: "https://portal.dodopayments.com/s_1" });
    expect(await p.createPortalSession({ providerCustomerId: "cus_1", returnUrl: "https://logbeam.io/billing" })).toEqual({ url: "https://portal.dodopayments.com/s_1" });
    expect(calls[0]).toEqual({
      url: "https://test.dodopayments.com/customers/cus_1/customer-portal/session?return_url=https%3A%2F%2Flogbeam.io%2Fbilling",
      method: "POST",
      body: undefined,
    });
    await expect(recorder(200, {}).p.createPortalSession({ providerCustomerId: "cus_1", returnUrl: "https://x" })).rejects.toThrow(/no link/);
  });
});

describe("parseDodoProducts", () => {
  it("parses and validates the env value", () => {
    expect(parseDodoProducts('[{"productId":"p","planId":"1m","interval":"month"}]')).toEqual([{ productId: "p", planId: "1m", interval: "month" }]);
    expect(() => parseDodoProducts("{}")).toThrow(/array/);
    expect(() => parseDodoProducts('[{"productId":"p","planId":"1m","interval":"week"}]')).toThrow(/interval/);
    expect(() => parseDodoProducts('[{"productId":"p","planId":"1m","interval":"month"},{"productId":"q","planId":"1m","interval":"month"}]')).toThrow(/two products/);
  });
});
