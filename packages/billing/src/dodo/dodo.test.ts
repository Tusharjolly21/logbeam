import { describe, expect, it } from "vitest";
import { createDodoProvider, parseDodoProducts } from "./provider";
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
        currentPeriodEnd: new Date("2027-01-04T10:00:00Z"),
      },
    });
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
    const r = await provider(fake).createCheckout({ workspaceId: "w1", planId: "1m", interval: "year", customerEmail: "ada@example.com", returnUrl: "https://logbeam.io/billing" });
    expect(r).toEqual({ url: "https://checkout.dodopayments.com/cks_1" });
    expect(calls[0]!.url).toBe("https://test.dodopayments.com/checkouts");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer test_key");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      product_cart: [{ product_id: "pdt_1m_year", quantity: 1 }],
      customer: { email: "ada@example.com" },
      return_url: "https://logbeam.io/billing",
      metadata: { workspace_id: "w1", plan_id: "1m", interval: "year" },
    });
  });

  it("throws on API errors, responses without a url, and unconfigured plans", async () => {
    const status = (s: number, body = "{}") => (async () => new Response(body, { status: s })) as unknown as typeof fetch;
    const req = { workspaceId: "w1", planId: "1m", interval: "month" as const, customerEmail: "a@b.co", returnUrl: "https://x" };
    await expect(provider(status(401)).createCheckout(req)).rejects.toThrow(/401/);
    await expect(provider(status(200)).createCheckout(req)).rejects.toThrow(/checkout_url/);
    await expect(provider(status(200)).createCheckout({ ...req, planId: "20m" })).rejects.toThrow(/no Dodo product/);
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
