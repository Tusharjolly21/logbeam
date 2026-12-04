import { sign } from "./signature";
import type { DodoProduct } from "./provider";

/** Shared fixtures for Dodo webhook tests. */
// Test-only secret: base64 of "logbeam-test-signing-key". Never a real Dodo secret.
export const SECRET = `whsec_${Buffer.from("logbeam-test-signing-key").toString("base64")}`;
export const NOW = new Date("2026-12-04T10:00:00Z");
export const PRODUCTS: DodoProduct[] = [
  { productId: "pdt_1m_month", planId: "1m", interval: "month" },
  { productId: "pdt_1m_year", planId: "1m", interval: "year" },
];

export async function signedHeaders(body: string, opts: { id?: string; at?: Date; secret?: string } = {}) {
  const id = opts.id ?? "msg_1";
  const ts = String(Math.floor((opts.at ?? NOW).getTime() / 1000));
  const sig = await sign(opts.secret ?? SECRET, id, ts, body);
  return new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` });
}

export const subscriptionEvent = (over: Record<string, unknown> = {}, type = "subscription.active", timestamp = NOW.toISOString()) =>
  JSON.stringify({
    business_id: "bus_1",
    type,
    timestamp,
    data: {
      payload_type: "Subscription",
      subscription_id: "sub_1",
      status: "active",
      product_id: "pdt_1m_month",
      customer: { customer_id: "cus_1", email: "ada@example.com" },
      metadata: { workspace_id: "w1", plan_id: "1m", interval: "month" },
      next_billing_date: "2027-01-04T10:00:00Z",
      ...over,
    },
  });

