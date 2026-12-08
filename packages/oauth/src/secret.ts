import { createHash, randomBytes } from "node:crypto";

/**
 * Secrets carry a fixed prefix, like access tokens (lb_at_), so secret scanners can recognize a leak and
 * the MCP server can tell an OAuth token from an access token without a lookup.
 */
export const PREFIX = { access: "lb_oat_", refresh: "lb_ort_", code: "lb_oac_" } as const;
const SHAPE = /^lb_(oat|ort|oac)_[A-Za-z0-9_-]{43}$/;

export function newSecret(kind: keyof typeof PREFIX): string {
  return PREFIX[kind] + randomBytes(32).toString("base64url");
}

export function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function looksLikeSecret(value: string, kind: keyof typeof PREFIX): boolean {
  return SHAPE.test(value) && value.startsWith(PREFIX[kind]);
}

/** PKCE S256 (RFC 7636): base64url(SHA-256(verifier)). */
export function s256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function newClientId(): string {
  return "lbc_" + randomBytes(16).toString("base64url");
}

export function newId(): string {
  return randomBytes(12).toString("base64url");
}
