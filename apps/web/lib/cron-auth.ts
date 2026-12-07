import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/**
 * Checks `Authorization: Bearer <CRON_SECRET>` (the header Vercel Cron and most schedulers send), for every
 * /api/cron route.
 * Closed when no secret is configured. Compares digests so timing reveals nothing about the secret.
 */
export function cronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  return timingSafeEqual(digest(header.slice("Bearer ".length)), digest(secret));
}
