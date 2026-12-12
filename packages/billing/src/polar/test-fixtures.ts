import { createHmac } from "node:crypto";
import { sign } from "@logbeam/shared";
import type { PolarProduct } from "./provider";

/** Shared fixtures for Polar webhook tests. */
// Test-only secret: base64 of "logbeam-polar-test-key". Never a real Polar secret.
export const SECRET = `whsec_${Buffer.from("logbeam-polar-test-key").toString("base64")}`;
export const NOW = new Date("2026-12-12T10:00:00Z");
export const PRODUCTS: PolarProduct[] = [
  { productId: "prod-1m-month", planId: "1m", interval: "month" },
  { productId: "prod-1m-year", planId: "1m", interval: "year" },
];

/** Standard Webhooks headers, signed the way Polar signs secrets made since September 2026 (or the older way). */
export async function signedHeaders(body: string, opts: { id?: string; at?: Date; secret?: string; legacy?: boolean } = {}) {
  const id = opts.id ?? "msg_1";
  const ts = String(Math.floor((opts.at ?? NOW).getTime() / 1000));
  const secret = opts.secret ?? SECRET;
  const sig = opts.legacy
    ? createHmac("sha256", Buffer.from(secret, "utf8")).update(`${id}.${ts}.${body}`).digest("base64")
    : await sign(secret, id, ts, body);
  return new Headers({ "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` });
}

export const subscriptionEvent = (over: Record<string, unknown> = {}, type = "subscription.active") =>
  JSON.stringify({
    type,
    timestamp: NOW.toISOString(),
    data: {
      id: "sub-1",
      created_at: "2026-12-12T09:00:00Z",
      modified_at: NOW.toISOString(),
      status: "active",
      product_id: "prod-1m-month",
      customer_id: "cus-1",
      customer: { id: "cus-1", email: "ada@example.com" },
      metadata: { workspace_id: "w1", plan_id: "1m", interval: "month" },
      current_period_start: "2026-12-12T09:00:00Z",
      current_period_end: "2027-01-12T09:00:00Z",
      cancel_at_period_end: false,
      trial_start: null,
      trial_end: null,
      ended_at: null,
      ends_at: null,
      pending_update: null,
      ...over,
    },
  });
