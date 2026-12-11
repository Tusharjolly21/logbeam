import { createHash, randomBytes } from "node:crypto";

/** Longest address SMTP allows. */
export const MAX_EMAIL_LENGTH = 254;
export const MAX_SOURCE_LENGTH = 200;
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;

/** The address as stored: trimmed and lower-cased, or null when it is not a plausible email address. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > MAX_EMAIL_LENGTH || !EMAIL_RE.test(email)) return null;
  return email;
}

/**
 * The page a visitor joined from, kept so the owner can see which pages bring people in. Only a same-site path
 * is kept (no query string, which can carry personal data, and no other site's address); anything else is "".
 */
export function sourcePath(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const path = raw.trim().split(/[?#]/, 1)[0] ?? "";
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return "";
  if (path.length > MAX_SOURCE_LENGTH || !/^[\w\-./~%]*$/.test(path)) return "";
  return path;
}

/** A random token for the "leave the list" link: 32 bytes, URL-safe. */
export function newLeaveToken(): string {
  return randomBytes(32).toString("base64url");
}

/** What the database keeps instead of the token. */
export function hashLeaveToken(token: string): string {
  return createHash("sha256").update(`waitlist-leave|${token}`).digest("hex");
}

/** Tokens are 43 URL-safe characters; anything else is not worth a database lookup. */
export function isLeaveToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}
