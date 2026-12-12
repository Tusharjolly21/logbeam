import { describe, expect, it } from "vitest";
import { ProviderConflictError } from "../ports";
import { checkoutBody, isIpAddress, polarErrorReason, trialFields } from "./api-shapes";
import { createPolarProvider, parsePolarProducts, PolarApiError } from "./provider";
import { NOW, PRODUCTS, SECRET, signedHeaders, subscriptionEvent } from "./test-fixtures";

const provider = (fetchImpl?: typeof fetch, mode: "sandbox" | "production" = "sandbox") =>
  createPolarProvider({ accessToken: "polar_oat_test", webhookSecret: SECRET, mode, products: PRODUCTS, now: () => NOW, fetch: fetchImpl });

const parse = async (body: string, opts?: Parameters<typeof signedHeaders>[1]) => provider().parseWebhook(await signedHeaders(body, opts), body);
const subOf = async (body: string) => {
  const r = await parse(body);
  if (!r.ok || r.event.kind !== "subscription") throw new Error(`expected a subscription event, got ${JSON.stringify(r)}`);
  return r.event;
};

describe("Polar provider: webhook signatures", () => {
  it("accepts standard secrets and older secrets keyed by the whole string", async () => {
    const body = subscriptionEvent();
    expect((await parse(body)).ok).toBe(true);
    expect((await parse(body, { legacy: true })).ok).toBe(true);
  });

  it("refuses a tampered body, another secret, missing headers and an old delivery", async () => {
    const body = subscriptionEvent();
    const h = await signedHeaders(body);
    expect(await provider().parseWebhook(h, body.replace("sub-1", "sub-2"))).toEqual({ ok: false, error: "invalid_signature" });
    expect(await parse(body, { secret: `whsec_${Buffer.from("other").toString("base64")}` })).toEqual({ ok: false, error: "invalid_signature" });
    expect(await provider().parseWebhook(new Headers(), body)).toEqual({ ok: false, error: "invalid_signature" });
    expect(await parse(body, { at: new Date(NOW.getTime() - 6 * 60_000) })).toEqual({ ok: false, error: "invalid_signature" });
  });
});

describe("Polar provider: webhooks", () => {
  it("maps a subscription event to LogBeam terms", async () => {
    expect(await parse(subscriptionEvent())).toEqual({
      ok: true,
      event: {
        kind: "subscription", eventId: "msg_1", occurredAt: NOW, workspaceId: "w1", providerSubscriptionId: "sub-1",
        providerCustomerId: "cus-1", planId: "1m", interval: "month", status: "active",
        currentPeriodEnd: new Date("2027-01-12T09:00:00Z"), trialEndsAt: null, cancelAtPeriodEnd: false, scheduledChange: null,
      },
    });
  });

  it("reads a card trial as active with its end date", async () => {
    const e = await subOf(subscriptionEvent({ status: "trialing", trial_start: "2026-12-12T09:00:00Z", trial_end: "2026-12-26T09:00:00Z" }, "subscription.created"));
    expect(e).toMatchObject({ status: "active", trialEndsAt: new Date("2026-12-26T09:00:00Z") });
  });

  it.each([
    ["past_due", "past_due"], ["unpaid", "on_hold"], ["paused", "on_hold"], ["incomplete_expired", "expired"],
  ])("maps Polar status %s to %s", async (polar, ours) => {
    expect((await subOf(subscriptionEvent({ status: polar }))).status).toBe(ours);
  });

  it("ends a canceled subscription when Polar ended it, not at the old period end", async () => {
    const revoked = await subOf(subscriptionEvent({ status: "canceled", cancel_at_period_end: true, ended_at: "2026-12-12T09:30:00Z" }, "subscription.revoked"));
    expect(revoked).toMatchObject({ status: "cancelled", currentPeriodEnd: new Date("2026-12-12T09:30:00Z"), cancelAtPeriodEnd: false });
    const noEnd = await subOf(subscriptionEvent({ status: "canceled" }));
    expect(noEnd.currentPeriodEnd).toEqual(new Date("2027-01-12T09:00:00Z"));
  });

  it("reads a pending cancellation and a scheduled downgrade", async () => {
    const e = await subOf(subscriptionEvent({
      cancel_at_period_end: true,
      pending_update: { applies_at: "2027-01-12T09:00:00Z", product_id: "prod-1m-year", seats: null, units: null },
    }, "subscription.updated"));
    expect(e).toMatchObject({ cancelAtPeriodEnd: true, scheduledChange: { planId: "1m", interval: "year", effectiveAt: new Date("2027-01-12T09:00:00Z") } });
  });

  it("drops a scheduled change to a product LogBeam does not sell, or without a date", async () => {
    for (const pending_update of [{ product_id: "prod-other", applies_at: NOW.toISOString() }, { product_id: "prod-1m-year" }, "soon"]) {
      expect((await subOf(subscriptionEvent({ pending_update }))).scheduledChange).toBeNull();
    }
  });

  it("orders events by modified_at, falling back to created_at for a fresh subscription", async () => {
    expect((await subOf(subscriptionEvent({ modified_at: null }))).occurredAt).toEqual(new Date("2026-12-12T09:00:00Z"));
  });

  it("reads the product and customer from nested objects when the flat ids are missing", async () => {
    const e = await subOf(subscriptionEvent({ product_id: undefined, product: { id: "prod-1m-year" }, customer_id: undefined }));
    expect(e).toMatchObject({ planId: "1m", interval: "year", providerCustomerId: "cus-1" });
  });

  it("ignores order and checkout events and unfinished checkouts", async () => {
    const order = JSON.stringify({ type: "order.paid", timestamp: NOW.toISOString(), data: { id: "ord-1" } });
    expect(await parse(order)).toEqual({ ok: true, event: { kind: "ignored", eventId: "msg_1", type: "order.paid" } });
    const r = await parse(subscriptionEvent({ status: "incomplete" }, "subscription.created"));
    expect(r.ok && r.event.kind).toBe("ignored");
  });

  it("refuses malformed, unknown-status and unknown-product events", async () => {
    expect(await parse("nope")).toEqual({ ok: false, error: "invalid_payload" });
    expect(await parse(subscriptionEvent({ id: undefined }))).toEqual({ ok: false, error: "invalid_payload" });
    expect(await parse(subscriptionEvent({ status: "levitating" }))).toEqual({ ok: false, error: "invalid_payload" });
    expect(await parse(subscriptionEvent({ product_id: "prod-other" }))).toEqual({ ok: false, error: "unknown_product" });
  });

  it("allows a missing workspace id (the service matches by subscription id)", async () => {
    expect((await subOf(subscriptionEvent({ metadata: {} }))).workspaceId).toBeNull();
  });
});

type Call = { url: string; method: string; body: unknown; auth: string | undefined };
const recorder = (status = 200, body: unknown = {}) => {
  const calls: Call[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, method: init.method ?? "GET", body: init.body === undefined ? undefined : JSON.parse(init.body as string), auth: (init.headers as Record<string, string>).authorization });
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, fake, p: provider(fake) };
};

describe("Polar provider: checkout", () => {
  const req = { workspaceId: "w1", planId: "1m", interval: "year" as const, customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing", trialDays: 14 };

  it("creates a checkout for the plan's product with the trial and workspace metadata", async () => {
    const { calls, p } = recorder(201, { id: "chk-1", url: "https://buy.polar.sh/polar_c_1" });
    expect(await p.createCheckout(req)).toEqual({ url: "https://buy.polar.sh/polar_c_1" });
    expect(calls).toEqual([{
      url: "https://sandbox-api.polar.sh/v1/checkouts/",
      method: "POST",
      auth: "Bearer polar_oat_test",
      body: {
        products: ["prod-1m-year"], customer_email: "ada@example.com", success_url: "https://logbeam.io/billing",
        allow_trial: true, trial_interval: "day", trial_interval_count: 14,
        metadata: { workspace_id: "w1", plan_id: "1m", interval: "year" },
      },
    }]);
  });

  it("turns the trial off when the workspace already had one, and uses production in production mode", async () => {
    const calls: string[] = [];
    let sent: Record<string, unknown> = {};
    const fake = (async (url: string, init: RequestInit) => {
      calls.push(url);
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ url: "https://buy.polar.sh/c" }), { status: 201 });
    }) as unknown as typeof fetch;
    await provider(fake, "production").createCheckout({ ...req, trialDays: 0 });
    expect(calls).toEqual(["https://api.polar.sh/v1/checkouts/"]);
    expect(sent).toMatchObject({ allow_trial: false });
    expect(sent).not.toHaveProperty("trial_interval");
  });

  it("sends the buyer's IP address so Polar charges in their currency, and leaves out anything that is not an address", async () => {
    let sent: Record<string, unknown> = {};
    const fake = (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify({ url: "https://buy.polar.sh/c" }), { status: 201 });
    }) as unknown as typeof fetch;
    await provider(fake).createCheckout({ ...req, customerIpAddress: "103.21.244.7" });
    expect(sent).toMatchObject({ customer_ip_address: "103.21.244.7" });
    await provider(fake).createCheckout({ ...req, customerIpAddress: "unknown" });
    expect(sent).not.toHaveProperty("customer_ip_address");
    expect(sent).not.toHaveProperty("currency");
    await provider(fake).createCheckout({ ...req, customerIpAddress: "103.21.244.7", currency: "eur" });
    expect(sent).toMatchObject({ customer_ip_address: "103.21.244.7", currency: "eur" });
  });

  it("puts Polar's reason for a refused checkout in the error, and fails on a missing url or unsold plan", async () => {
    await expect(recorder(422, { detail: [{ loc: ["body", "products"], msg: "Product is archived", type: "value_error" }] }).p.createCheckout(req))
      .rejects.toThrow("Polar checkout failed with 422: body.products: Product is archived");
    await expect(recorder(201, {}).p.createCheckout(req)).rejects.toThrow(/no url/);
    await expect(recorder().p.createCheckout({ ...req, planId: "20m" })).rejects.toThrow(/no Polar product/);
  });
});

describe("Polar provider: managing a subscription", () => {
  const change = { providerSubscriptionId: "sub/1", planId: "1m", interval: "year" as const };

  it("upgrades now with a prorated charge", async () => {
    const { calls, p } = recorder();
    await p.changePlan({ ...change, timing: "now" });
    expect(calls).toMatchObject([{ url: "https://sandbox-api.polar.sh/v1/subscriptions/sub%2F1", method: "PATCH", body: { product_id: "prod-1m-year", proration_behavior: "invoice" } }]);
  });

  it("schedules a downgrade for the renewal and changes a trial without charging", async () => {
    const { calls, p } = recorder();
    await p.changePlan({ ...change, timing: "period_end" });
    await p.changePlan({ ...change, timing: "trial" });
    expect(calls.map((c) => c.body)).toEqual([
      { product_id: "prod-1m-year", proration_behavior: "next_period" },
      { product_id: "prod-1m-year", proration_behavior: "prorate" },
    ]);
  });

  it("reports a declined card, an inactive subscription and a pending update as conflicts", async () => {
    for (const status of [402, 403, 409]) {
      await expect(recorder(status, { error: "SubscriptionLocked", detail: "pending" }).p.changePlan({ ...change, timing: "now" })).rejects.toBeInstanceOf(ProviderConflictError);
    }
    await expect(recorder(500).p.changePlan({ ...change, timing: "now" })).rejects.toBeInstanceOf(PolarApiError);
    await expect(recorder().p.changePlan({ ...change, planId: "20m", timing: "now" })).rejects.toThrow(/no Polar product/);
  });

  it("clears a scheduled change, cancels at period end and resumes", async () => {
    const { calls, p } = recorder();
    await p.cancelScheduledChange("sub-1");
    await p.setCancelAtPeriodEnd("sub-1", true);
    await p.setCancelAtPeriodEnd("sub-1", false);
    expect(calls.map((c) => [c.method, c.url, c.body])).toEqual([
      ["PATCH", "https://sandbox-api.polar.sh/v1/subscriptions/sub-1", { pending_update: null }],
      ["PATCH", "https://sandbox-api.polar.sh/v1/subscriptions/sub-1", { cancel_at_period_end: true }],
      ["PATCH", "https://sandbox-api.polar.sh/v1/subscriptions/sub-1", { cancel_at_period_end: false }],
    ]);
  });

  it("opens a customer portal session that returns to LogBeam", async () => {
    const { calls, p } = recorder(201, { customer_portal_url: "https://polar.sh/acme/portal?customer_session_token=x" });
    expect(await p.createPortalSession({ providerCustomerId: "cus-1", returnUrl: "https://logbeam.io/billing" })).toEqual({ url: "https://polar.sh/acme/portal?customer_session_token=x" });
    expect(calls[0]).toMatchObject({ url: "https://sandbox-api.polar.sh/v1/customer-sessions/", method: "POST", body: { customer_id: "cus-1", return_url: "https://logbeam.io/billing" } });
    await expect(recorder(201, {}).p.createPortalSession({ providerCustomerId: "cus-1", returnUrl: "https://x" })).rejects.toThrow(/customer_portal_url/);
  });
});

describe("Polar request shapes", () => {
  it("builds the trial fields and checkout body", () => {
    expect(trialFields(14)).toEqual({ allow_trial: true, trial_interval: "day", trial_interval_count: 14 });
    expect(trialFields(0)).toEqual({ allow_trial: false });
    expect(checkoutBody({ productId: "p", customerEmail: "a@b.co", successUrl: "https://x", trialDays: 0, metadata: { k: "v" } }))
      .toEqual({ products: ["p"], customer_email: "a@b.co", success_url: "https://x", allow_trial: false, metadata: { k: "v" } });
  });

  it("tells IP addresses from anything else", () => {
    for (const ok of ["1.2.3.4", "255.255.255.255", "2001:db8::1", "::1", "2001:0db8:85a3:0000:0000:8a2e:0370:7334", "::ffff:192.168.0.1"]) expect(isIpAddress(ok)).toBe(true);
    for (const bad of [null, undefined, "", "unknown", "256.1.1.1", "1.2.3", "1.2.3.4, 5.6.7.8", "example.com", "2001:db8::1::2", "1:2:3:g::"]) expect(isIpAddress(bad)).toBe(false);
  });

  it("reads Polar's error name and detail, never echoing a body that is not JSON", async () => {
    expect(await polarErrorReason(new Response(JSON.stringify({ error: "PaymentFailed", detail: "Card declined" })))).toBe("PaymentFailed: Card declined");
    expect(await polarErrorReason(new Response("<html>secret</html>"))).toBe("no reason given");
    expect(await polarErrorReason(new Response("{}"))).toBe("no reason given");
  });
});

describe("parsePolarProducts", () => {
  it("parses and validates the env value, naming POLAR_PRODUCTS", () => {
    expect(parsePolarProducts('[{"productId":"p","planId":"1m","interval":"month"}]')).toEqual([{ productId: "p", planId: "1m", interval: "month" }]);
    expect(() => parsePolarProducts("{}")).toThrow(/POLAR_PRODUCTS must be a JSON array/);
    expect(() => parsePolarProducts('[{"productId":"p","planId":"1m","interval":"week"}]')).toThrow(/POLAR_PRODUCTS\[0\]/);
  });
});
