import { DEFAULT_TOLERANCE_SEC, standardWebhookKey, verifyWithKeys, type SignatureCheck } from "@logbeam/shared";

/**
 * Checks a Polar webhook signature. Polar signs with Standard Webhooks: secrets made since September 2026 are
 * standard (the base64 part of "whsec_…" is the key); older ones use the UTF-8 bytes of the whole secret. Both are
 * tried, as Polar's own SDK does, so either kind of endpoint works.
 */
export function verifyPolarSignature(secret: string, headers: Headers, rawBody: string, now: Date, toleranceSec = DEFAULT_TOLERANCE_SEC): Promise<SignatureCheck> {
  const keys = [new TextEncoder().encode(secret) as Uint8Array<ArrayBuffer>];
  const standard = standardWebhookKey(secret);
  if (standard && standard.length > 0) keys.push(standard);
  return verifyWithKeys(keys, headers, rawBody, now, toleranceSec);
}
