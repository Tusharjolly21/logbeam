import "server-only";
import {
  createMemoryShareLinkStore,
  createPostgresShareLinkStore,
  createShareLinkService,
  type ShareLinkService,
} from "@logbeam/sites";
import { createLimiter, createPostgresLimiter, type Limiter } from "@logbeam/auth";
import { poolFor } from "./db";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamShareLinks?: ShareLinkService; __logbeamShareUnlock?: { ip: Limiter; link: Limiter } };

/** Share links in Postgres (db/postgres/010_share_links.sql, 033_share_options.sql), or in memory in demo mode. */
export function shareLinks(env: Record<string, string | undefined> = process.env): ShareLinkService {
  if (!g.__logbeamShareLinks) {
    const store = env.DATABASE_URL ? createPostgresShareLinkStore(poolFor(env.DATABASE_URL)) : createMemoryShareLinkStore();
    g.__logbeamShareLinks = createShareLinkService(siteStore(), store);
  }
  return g.__logbeamShareLinks;
}

/**
 * Wrong share-link passwords, shared by every server process through Postgres: 10 per address and 100 per link in
 * 15 minutes. The per-link cap stops a guessing spread over many addresses without letting one address lock
 * everyone else out.
 */
export function shareUnlockLimiters(env: Record<string, string | undefined> = process.env): { ip: Limiter; link: Limiter } {
  const make = (name: string, max: number): Limiter =>
    env.DATABASE_URL ? createPostgresLimiter(poolFor(env.DATABASE_URL), { name, max, windowMs: 15 * 60_000 }) : createLimiter(Date.now, max);
  g.__logbeamShareUnlock ??= { ip: make("share-unlock-ip", 10), link: make("share-unlock-link", 100) };
  return g.__logbeamShareUnlock;
}
