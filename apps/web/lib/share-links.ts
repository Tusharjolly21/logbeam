import "server-only";
import {
  createMemoryShareLinkStore,
  createPostgresShareLinkStore,
  createShareLinkService,
  type ShareLinkService,
} from "@logbeam/sites";
import { poolFor } from "./db";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamShareLinks?: ShareLinkService };

/** Share links in Postgres (db/postgres/010_share_links.sql), or in memory in demo mode. */
export function shareLinks(env: Record<string, string | undefined> = process.env): ShareLinkService {
  if (!g.__logbeamShareLinks) {
    const store = env.DATABASE_URL ? createPostgresShareLinkStore(poolFor(env.DATABASE_URL)) : createMemoryShareLinkStore();
    g.__logbeamShareLinks = createShareLinkService(siteStore(), store);
  }
  return g.__logbeamShareLinks;
}
