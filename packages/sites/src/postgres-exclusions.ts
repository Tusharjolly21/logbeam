import { MAX_EXCLUSIONS_PER_SITE, type ExclusionStore, type SiteExclusion } from "./exclusions";
import type { Queryable } from "./postgres-store";

const toExclusion = (r: Record<string, any>): SiteExclusion => ({ id: r.id, siteId: r.site_id, kind: r.kind, value: r.value, createdAt: new Date(r.created_at) });

/** Postgres adapter for db/postgres/029_site_exclusions.sql. */
export function createPostgresExclusionStore(db: Queryable, max = MAX_EXCLUSIONS_PER_SITE): ExclusionStore {
  return {
    async list(siteId) {
      const { rows } = await db.query("SELECT id, site_id, kind, value, created_at FROM site_exclusions WHERE site_id = $1 ORDER BY created_at, id", [siteId]);
      return rows.map(toExclusion);
    },

    // One statement: inserts only under the limit, and does nothing on a duplicate. Two saves racing at the
    // limit can both pass the count, so a site can end one rule over it; the cap only bounds the check's cost.
    async add(siteId, e) {
      const { rows } = await db.query(
        `INSERT INTO site_exclusions (id, site_id, kind, value)
         SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM site_exclusions WHERE site_id = $2) < $5
         ON CONFLICT (site_id, kind, value) DO NOTHING
         RETURNING id, site_id, kind, value, created_at`,
        [crypto.randomUUID(), siteId, e.kind, e.value, max],
      );
      if (rows[0]) return { ok: true, exclusion: toExclusion(rows[0]) };
      const dup = await db.query("SELECT 1 FROM site_exclusions WHERE site_id = $1 AND kind = $2 AND value = $3", [siteId, e.kind, e.value]);
      return { ok: false, error: dup.rows.length > 0 ? "duplicate" : "limit" };
    },

    async remove(siteId, id) {
      const { rows } = await db.query("DELETE FROM site_exclusions WHERE site_id = $1 AND id = $2 RETURNING id", [siteId, id]);
      return rows.length === 1;
    },
  };
}
