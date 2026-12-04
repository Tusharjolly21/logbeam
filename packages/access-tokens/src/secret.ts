import { createHash, randomBytes } from "node:crypto";

/**
 * Secrets look like `lb_at_<43 base64url chars>` (256 bits). The fixed prefix lets secret scanners
 * (GitHub push protection and others) recognize a leaked token.
 */
export const TOKEN_PREFIX = "lb_at_";
const SECRET_RE = /^lb_at_[A-Za-z0-9_-]{43}$/;
const DISPLAY_CHARS = 4;

export function generateSecret(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

/** Cheap shape check before touching the store, so junk headers cost no query. */
export function looksLikeSecret(value: string): boolean {
  return SECRET_RE.test(value);
}

export function displayPrefix(secret: string): string {
  return secret.slice(0, TOKEN_PREFIX.length + DISPLAY_CHARS);
}
