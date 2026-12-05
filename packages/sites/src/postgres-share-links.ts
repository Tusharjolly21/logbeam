import type { Queryable } from "./postgres-store";
import type { ShareLinkStore } from "./share-links";

/** Postgres adapter for db/postgres/010_share_links.sql. */
export function createPostgresShareLinkStore(db: Queryable): ShareLinkStore {
  const toLink = (r: Record<string, any>) => ({ token: r.token as string, createdAt: new Date(r.created_at) });
  return {
    async get(siteId) {
      const { rows } = await db.query("SELECT token, created_at FROM site_share_links WHERE site_id = $1", [siteId]);
      return rows[0] ? toLink(rows[0]) : null;
    },

    async set(siteId, token) {
      const { rows } = await db.query(
        `INSERT INTO site_share_links (site_id, token) VALUES ($1, $2)
         ON CONFLICT (site_id) DO UPDATE SET token = EXCLUDED.token, created_at = now()
         RETURNING token, created_at`,
        [siteId, token],
      );
      return toLink(rows[0]!);
    },

    // A no-op update on conflict makes RETURNING give back the link already in place, in one statement.
    async setIfNone(siteId, token) {
      const { rows } = await db.query(
        `INSERT INTO site_share_links (site_id, token) VALUES ($1, $2)
         ON CONFLICT (site_id) DO UPDATE SET site_id = site_share_links.site_id
         RETURNING token, created_at`,
        [siteId, token],
      );
      return toLink(rows[0]!);
    },

    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_share_links WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },

    async getSiteId(token) {
      const { rows } = await db.query("SELECT site_id FROM site_share_links WHERE token = $1", [token]);
      return rows[0]?.site_id ?? null;
    },
  };
}
