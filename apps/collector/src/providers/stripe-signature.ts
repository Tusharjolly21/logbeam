/**
 * Stripe's webhook signature check (https://docs.stripe.com/webhooks#verify-manually):
 * `Stripe-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>…]`, where each v1 is an HMAC-SHA256 of
 * "<t>.<raw body>" keyed with the whole "whsec_…" string. During a secret roll Stripe signs with
 * both secrets, so any matching v1 passes. Uses WebCrypto, like the Standard Webhooks check.
 */
import type { SignatureResult } from "./common";

export const STRIPE_TOLERANCE_SEC = 5 * 60;

export async function signStripe(secret: string, timestamp: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${body}`)));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares without an early exit, so timing does not reveal how many leading characters matched. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyStripeSignature(
  secret: string,
  headers: Headers,
  rawBody: string,
  now: Date,
  toleranceSec = STRIPE_TOLERANCE_SEC,
): Promise<SignatureResult> {
  const header = headers.get("stripe-signature");
  if (!header) return { ok: false, reason: "missing_headers" };
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const eq = part.indexOf("=");
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === "t") timestamp = value;
    else if (key === "v1" && value) signatures.push(value.toLowerCase());
  }
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };
  // Rejecting old (and far-future) timestamps stops a captured delivery from being replayed later.
  if (Math.abs(now.getTime() / 1000 - Number(timestamp)) > toleranceSec) return { ok: false, reason: "too_old" };
  if (signatures.length === 0) return { ok: false, reason: "missing_headers" };
  const expected = await signStripe(secret, timestamp, rawBody);
  return signatures.some((s) => constantTimeEqual(s, expected)) ? { ok: true } : { ok: false, reason: "mismatch" };
}
