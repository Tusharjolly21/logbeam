import { createHmac, timingSafeEqual } from "node:crypto";

/** Session token: base64url(email) "." expiry-ms "." HMAC-SHA256 of both. Stateless, signed. */

export const SESSION_COOKIE = "lb_session";
export const SESSION_TTL_MS = 7 * 86_400_000;

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(email: string, secret: string, now = Date.now()): string {
  const payload = `${Buffer.from(email).toString("base64url")}.${now + SESSION_TTL_MS}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** Returns the email if the token is authentic and not expired. */
export function readSessionToken(token: string | undefined, secret: string, now = Date.now()): string | null {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [emailB64, exp, mac] = parts as [string, string, string];
  const expected = Buffer.from(sign(`${emailB64}.${exp}`, secret));
  const given = Buffer.from(mac);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (!/^\d+$/.test(exp) || Number(exp) <= now) return null;
  return Buffer.from(emailB64, "base64url").toString();
}

/** Small in-memory limiter for failed logins: max attempts per key per window. Per process only. */
export class AttemptLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly max = 10, private readonly windowMs = 15 * 60_000) {}

  blocked(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    this.hits.set(key, recent);
    return recent.length >= this.max;
  }

  fail(key: string, now = Date.now()): void {
    const list = this.hits.get(key) ?? [];
    list.push(now);
    this.hits.set(key, list);
  }

  reset(key: string): void {
    this.hits.delete(key);
  }
}
