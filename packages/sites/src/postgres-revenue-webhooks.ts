import type { Queryable } from "./postgres-store";
import { isRevenueProvider, type RevenueWebhookStore } from "./revenue-webhooks";

/** Postgres adapter for db/postgres/014_revenue_webhooks.sql. Rows hold the sealed secret, never the plain one. */
export function createPostgresRevenueWebhookStore(db: Queryable): RevenueWebhookStore {
  return {
    async create(siteId, provider, webhookId) {
      await db.query(
        `INSERT INTO site_revenue_webhooks (site_id, provider, webhook_id) VALUES ($1, $2, $3) ON CONFLICT (site_id, provider) DO NOTHING`,
        [siteId, provider, webhookId],
      );
    },

    async setSecret(siteId, provider, sealedSecret) {
      const { rows } = await db.query(
        "UPDATE site_revenue_webhooks SET sealed_secret = $3, secret_saved_at = now() WHERE site_id = $1 AND provider = $2 RETURNING site_id",
        [siteId, provider, sealedSecret],
      );
      return rows.length === 1;
    },

    async getByWebhookId(webhookId) {
      const { rows } = await db.query(
        `SELECT s.id, s.mode, w.provider, w.sealed_secret FROM site_revenue_webhooks w JOIN sites s ON s.id = w.site_id WHERE w.webhook_id = $1`,
        [webhookId],
      );
      const r = rows[0];
      return r && isRevenueProvider(r.provider) ? { site: { id: r.id, mode: r.mode }, provider: r.provider, sealedSecret: r.sealed_secret } : null;
    },

    async list(siteId) {
      const { rows } = await db.query(
        "SELECT provider, webhook_id, sealed_secret IS NOT NULL AS has_secret, created_at FROM site_revenue_webhooks WHERE site_id = $1 ORDER BY provider",
        [siteId],
      );
      return rows
        .filter((r) => isRevenueProvider(r.provider))
        .map((r) => ({ provider: r.provider, webhookId: r.webhook_id, hasSecret: r.has_secret === true, createdAt: new Date(r.created_at) }));
    },

    async remove(siteId, provider) {
      const { rows } = await db.query("DELETE FROM site_revenue_webhooks WHERE site_id = $1 AND provider = $2 RETURNING site_id", [siteId, provider]);
      return rows.length === 1;
    },
  };
}
