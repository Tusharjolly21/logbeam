/**
 * Standard Webhooks signature check (https://www.standardwebhooks.com), which Dodo Payments uses:
 * HMAC-SHA256 over "{webhook-id}.{webhook-timestamp}.{raw body}", keyed with the base64 part of the
 * "whsec_..." secret, sent as space-separated "v1,<base64>" entries in webhook-signature.
 * Uses WebCrypto so it runs unchanged on Node 22 and Cloudflare Workers.
 */

export const DEFAULT_TOLERANCE_SEC = 5 * 60;

export type SignatureCheck = { ok: true; id: string } | { ok: false; reason: "missing_headers" | "bad_timestamp" | "too_old" | "mismatch" | "bad_secret" };

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

/** Compares without an early exit, so timing does not reveal how many leading characters matched. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function macBase64(key: Uint8Array<ArrayBuffer>, content: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return bytesToBase64(new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(content))));
}

export async function sign(secret: string, id: string, timestamp: string, body: string): Promise<string | null> {
  const key = standardWebhookKey(secret);
  return key && key.length > 0 ? macBase64(key, `${id}.${timestamp}.${body}`) : null;
}

/**
 * Checks the Standard Webhooks headers against any of the given HMAC keys. Providers differ only in
 * how the key comes from the secret they show (Polar's older secrets use its UTF-8 bytes).
 */
export async function verifyWithKeys(
  keys: Uint8Array<ArrayBuffer>[],
  headers: Headers,
  rawBody: string,
  now: Date,
  toleranceSec = DEFAULT_TOLERANCE_SEC,
): Promise<SignatureCheck> {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const header = headers.get("webhook-signature");
  if (!id || !timestamp || !header) return { ok: false, reason: "missing_headers" };
  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad_timestamp" };
  // Rejecting old (and far-future) timestamps stops a captured delivery from being replayed later.
  if (Math.abs(now.getTime() / 1000 - Number(timestamp)) > toleranceSec) return { ok: false, reason: "too_old" };
  const usable = keys.filter((k) => k.length > 0);
  if (usable.length === 0) return { ok: false, reason: "bad_secret" };
  const sent = header.split(" ").flatMap((part) => {
    const [version, sig] = part.split(",", 2);
    return version === "v1" && sig ? [sig] : [];
  });
  for (const key of usable) {
    const expected = await macBase64(key, `${id}.${timestamp}.${rawBody}`);
    if (sent.some((sig) => constantTimeEqual(sig, expected))) return { ok: true, id };
  }
  return { ok: false, reason: "mismatch" };
}

/** The Standard Webhooks key: the base64 part of a "whsec_…" secret. */
export function standardWebhookKey(secret: string): Uint8Array<ArrayBuffer> | null {
  return base64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
}

export async function verifyWebhookSignature(
  secret: string,
  headers: Headers,
  rawBody: string,
  now: Date,
  toleranceSec = DEFAULT_TOLERANCE_SEC,
): Promise<SignatureCheck> {
  const key = standardWebhookKey(secret);
  return verifyWithKeys(key ? [key] : [], headers, rawBody, now, toleranceSec);
}
