import type { CrawlerKeyStore } from "./crawler-keys";
import type { Queryable } from "./postgres-store";

/**
 * Postgres adapter for db/postgres/013_crawler_keys.sql. The crawler service reads this table to
 * authenticate requests; the web app only creates, shows and removes keys.
 */
export function createPostgresCrawlerKeyStore(db: Queryable): CrawlerKeyStore {
  return {
    async set(siteId, hash, prefix) {
      await db.query(
        `INSERT INTO site_crawler_keys (site_id, key_hash, display_prefix) VALUES ($1, $2, $3)
         ON CONFLICT (site_id) DO UPDATE SET key_hash = EXCLUDED.key_hash, display_prefix = EXCLUDED.display_prefix, created_at = now()`,
        [siteId, hash, prefix],
      );
    },

    async info(siteId) {
      const { rows } = await db.query("SELECT display_prefix, created_at FROM site_crawler_keys WHERE site_id = $1", [siteId]);
      return rows[0] ? { prefix: rows[0].display_prefix, createdAt: new Date(rows[0].created_at) } : null;
    },

    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_crawler_keys WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },
  };
}
