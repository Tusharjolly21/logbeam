/** Strip fragment and sensitive-by-default query params, keep UTM and ref params. */
const KEEP_PARAMS = new Set(["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "source"]);

export function sanitizeUrl(raw: string): { path: string; host: string; utm: Record<string, string>; ref?: string } {
  const u = new URL(raw);
  const utm: Record<string, string> = {};
  let ref: string | undefined;
  for (const [k, v] of u.searchParams) {
    if (!KEEP_PARAMS.has(k)) continue;
    if (k.startsWith("utm_")) utm[k] = v.slice(0, 200);
    else ref = v.slice(0, 200);
  }
  return { path: u.pathname, host: u.hostname, utm, ref };
}

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Cookieless visitor id. HMAC over (UTC day, site, ip, user agent) keyed by a server secret.
 * The day is part of the input so ids rotate daily and cannot be linked across days.
 * The IP is only an input to the hash and is never stored.
 */
export async function privateVisitorId(
  secret: string,
  siteId: string,
  ip: string,
  userAgent: string,
  now: Date,
): Promise<string> {
  const day = now.toISOString().slice(0, 10);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${day}|${siteId}|${ip}|${userAgent}`));
  return toHex(sig).slice(0, 32);
}

const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|curl\/|wget|python-requests|httpclient/i;

export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return BOT_RE.test(userAgent);
}
