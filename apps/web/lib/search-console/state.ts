import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * The `state` of a "Connect Google" round trip: which site, who started it, and until when, signed with a key derived
 * from LOGBEAM_SECRETS_KEY. It is also bound to the browser that started it by a random nonce kept in an HttpOnly
 * cookie, so a link someone else started cannot attach their Google account to your site (login CSRF).
 */
export const STATE_COOKIE = "lb_google_state";
/** Ten minutes to get through Google's screens. */
export const STATE_TTL_MS = 10 * 60_000;

export interface OAuthIntent {
  siteId: string;
  userId: string;
}

/** A purpose-bound key, so the state signature can never stand in for any other use of the secrets key. */
export function stateKey(secretsKey: Buffer): Buffer {
  return createHmac("sha256", secretsKey).update("logbeam:google-oauth-state:v1").digest();
}

const sign = (key: Buffer, body: string) => createHmac("sha256", key).update(body).digest("base64url");

export function createOAuthState(key: Buffer, intent: OAuthIntent, now: Date): { state: string; nonce: string } {
  const nonce = randomBytes(18).toString("base64url");
  const body = Buffer.from(JSON.stringify({ s: intent.siteId, u: intent.userId, n: nonce, e: now.getTime() + STATE_TTL_MS })).toString("base64url");
  return { state: `${body}.${sign(key, body)}`, nonce };
}

/** The intent behind a state Google sent back, or null when it is forged, expired or from another browser. */
export function readOAuthState(key: Buffer, state: string | null, nonce: string | undefined, now: Date): OAuthIntent | null {
  if (!state || !nonce) return null;
  const [body, mac] = state.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(key, body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let v: { s?: unknown; u?: unknown; n?: unknown; e?: unknown };
  try {
    v = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof v.s !== "string" || typeof v.u !== "string" || typeof v.n !== "string" || typeof v.e !== "number") return null;
  if (v.e < now.getTime()) return null;
  const a = Buffer.from(v.n);
  const b = Buffer.from(nonce);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return { siteId: v.s, userId: v.u };
}
