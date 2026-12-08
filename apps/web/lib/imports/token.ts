import { createHmac } from "node:crypto";

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The upload token services/importd checks (internal/token): "v1.<importId>.<siteId>.<expUnix>.<mac>",
 * mac = base64url(HMAC-SHA256(secret, "v1|importId|siteId|expUnix")) without padding. Both sides share
 * LOGBEAM_IMPORT_SECRET; the shared test vector in token.test.ts keeps them in step.
 */
export function uploadToken(secret: string, importId: string, siteId: string, expiresAt: Date): string {
  if (!ID.test(importId) || !ID.test(siteId)) throw new Error("import and site ids must be 1-64 letters, digits, _ or -");
  const exp = Math.floor(expiresAt.getTime() / 1000);
  const mac = createHmac("sha256", secret).update(`v1|${importId}|${siteId}|${exp}`).digest("base64url");
  return `v1.${importId}.${siteId}.${exp}.${mac}`;
}
