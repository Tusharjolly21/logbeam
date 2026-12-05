import type { Queryable } from "./postgres-store";
import type { RevenueKeyStore } from "./revenue-keys";

/** Postgres adapter for db/postgres/007_revenue_keys.sql. */
export function createPostgresRevenueKeyStore(db: Queryable): RevenueKeyStore {
  return {
    async set(siteId, hash, prefix) {
      await db.query(
        `INSERT INTO site_revenue_keys (site_id, key_hash, display_prefix) VALUES ($1, $2, $3)
         ON CONFLICT (site_id) DO UPDATE SET key_hash = EXCLUDED.key_hash, display_prefix = EXCLUDED.display_prefix, created_at = now()`,
        [siteId, hash, prefix],
      );
    },

    async getSiteByHash(hash) {
      const { rows } = await db.query(
        `SELECT s.id, s.mode, s.allowed_origins FROM site_revenue_keys k JOIN sites s ON s.id = k.site_id WHERE k.key_hash = $1`,
        [hash],
      );
      const r = rows[0];
      return r ? { id: r.id, mode: r.mode, allowedOrigins: r.allowed_origins } : null;
    },

    async info(siteId) {
      const { rows } = await db.query("SELECT display_prefix, created_at FROM site_revenue_keys WHERE site_id = $1", [siteId]);
      return rows[0] ? { prefix: rows[0].display_prefix, createdAt: new Date(rows[0].created_at) } : null;
    },

    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_revenue_keys WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },
  };
}
