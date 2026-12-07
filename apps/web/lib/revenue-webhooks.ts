import "server-only";
import { randomBytes } from "node:crypto";
import {
  createMemoryRevenueWebhookStore,
  createPostgresRevenueWebhookStore,
  createRevenueWebhookService,
  createSecretBox,
  parseSecretKey,
  type RevenueWebhookService,
} from "@logbeam/sites";
import { poolFor } from "./db";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamRevenueWebhooks?: RevenueWebhookService | null };

/**
 * Payment provider connections in Postgres (db/postgres/014_revenue_webhooks.sql), sealed with
 * LOGBEAM_SECRETS_KEY, which the collector needs too. Null when Postgres is used without that key,
 * so the settings page can say what to set. Demo mode keeps them in memory under a throwaway key.
 */
export function revenueWebhooks(env: Record<string, string | undefined> = process.env): RevenueWebhookService | null {
  if (g.__logbeamRevenueWebhooks === undefined) {
    if (env.DATABASE_URL) {
      const key = parseSecretKey(env.LOGBEAM_SECRETS_KEY);
      g.__logbeamRevenueWebhooks = key ? createRevenueWebhookService(siteStore(), createPostgresRevenueWebhookStore(poolFor(env.DATABASE_URL)), createSecretBox(key)) : null;
    } else {
      const store = createMemoryRevenueWebhookStore(async (id) => ({ id, mode: "product" }));
      g.__logbeamRevenueWebhooks = createRevenueWebhookService(siteStore(), store, createSecretBox(randomBytes(32)));
    }
  }
  return g.__logbeamRevenueWebhooks;
}
