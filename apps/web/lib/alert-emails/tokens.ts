import { createHash, randomBytes } from "node:crypto";

/** 32 random bytes, base64url: unguessable, and safe in a URL without escaping. */
export function newRecipientToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What the database keeps instead of a confirmation token. */
export function hashConfirmToken(token: string): string {
  return createHash("sha256").update(`alert-recipient-confirm|${token}`).digest("hex");
}

/** Tokens are 43 URL-safe characters; anything else is not worth a database lookup. */
export function isRecipientToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}
