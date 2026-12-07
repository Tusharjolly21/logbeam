import { randomBytes } from "node:crypto";

/** 32 random bytes, base64url: unguessable, and safe in a URL without escaping. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What an unsubscribe token looks like, checked before it reaches the database. */
export function isTokenShaped(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(value);
}
