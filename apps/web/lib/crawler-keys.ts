import "server-only";
import { createCrawlerKeyService, createMemoryCrawlerKeyStore, createPostgresCrawlerKeyStore, type CrawlerKeyService } from "@logbeam/sites";
import { poolFor } from "./db";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamCrawlerKeys?: CrawlerKeyService };

/** Crawler keys in Postgres (db/postgres/013_crawler_keys.sql), or in memory in demo mode, where no crawler service reads them. */
export function crawlerKeys(env: Record<string, string | undefined> = process.env): CrawlerKeyService {
  if (!g.__logbeamCrawlerKeys) {
    const store = env.DATABASE_URL ? createPostgresCrawlerKeyStore(poolFor(env.DATABASE_URL)) : createMemoryCrawlerKeyStore();
    g.__logbeamCrawlerKeys = createCrawlerKeyService(siteStore(), store);
  }
  return g.__logbeamCrawlerKeys;
}
