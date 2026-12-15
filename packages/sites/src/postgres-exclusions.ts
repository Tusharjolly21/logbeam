import { AUTO_RULE_TTL_MS, MAX_EXCLUSIONS_PER_SITE, type ExclusionStore, type SiteExclusion } from "./exclusions";
import type { Queryable } from "./postgres-store";

const COLUMNS = "id, site_id, kind, value, created_at, auto, seen_at";
const toExclusion = (r: Record<string, any>): SiteExclusion => ({
  id: r.id,
  siteId: r.site_id,
  kind: r.kind,
  value: r.value,
  createdAt: new Date(r.created_at),
  auto: r.auto === true,
  seenAt: r.seen_at ? new Date(r.seen_at) : null,
});

/** SQL for "this automatic rule's network went unused for too long" (ruleIsLive in exclusions.ts). Numbers are code constants. */
const LAPSED = `seen_at IS NULL OR seen_at <= now() - CASE WHEN strpos(value, ':') > 0 THEN ${AUTO_RULE_TTL_MS.v6} ELSE ${AUTO_RULE_TTL_MS.v4} END * interval '1 millisecond'`;

/** Postgres adapter for db/postgres/029_site_exclusions.sql and 040_auto_own_visits.sql. */
export function createPostgresExclusionStore(db: Queryable, max = MAX_EXCLUSIONS_PER_SITE): ExclusionStore {
  return {
    async list(siteId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_exclusions WHERE site_id = $1 AND NOT (auto AND (${LAPSED})) ORDER BY created_at, id`, [siteId]);
      return rows.map(toExclusion);
    },

    // One statement: inserts only under the limit, and does nothing on a duplicate (an automatic rule with the same
    // value becomes the person's own instead). Two saves racing at the limit can both pass the count, so a site can
    // end one rule over it; the cap only bounds the check's cost.
    async add(siteId, e) {
      const { rows } = await db.query(
        `INSERT INTO site_exclusions (id, site_id, kind, value)
         SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM site_exclusions WHERE site_id = $2) < $5
         ON CONFLICT (site_id, kind, value) DO UPDATE SET auto = false, seen_at = NULL WHERE site_exclusions.auto
         RETURNING ${COLUMNS}`,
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

    async autoSites(siteIds) {
      if (siteIds.length === 0) return new Set();
      const { rows } = await db.query("SELECT site_id FROM site_auto_own_visits WHERE site_id = ANY($1)", [[...siteIds]]);
      return new Set(rows.map((r) => String(r.site_id)));
    },

    async setAuto(siteId, on) {
      if (on) {
        await db.query("INSERT INTO site_auto_own_visits (site_id) VALUES ($1) ON CONFLICT DO NOTHING", [siteId]);
        return;
      }
      await db.query("DELETE FROM site_auto_own_visits WHERE site_id = $1", [siteId]);
      await db.query("DELETE FROM site_exclusions WHERE site_id = $1 AND auto", [siteId]);
    },

    // Two statements: a lapsed rule with the same value is removed before the insert, which then adds it afresh (one
    // statement cannot delete and upsert the same row). Automatic rules do not count towards the per-site limit: a
    // member leaves at most a few behind before they lapse.
    async noteAuto(siteIds, e) {
      if (siteIds.length === 0) return [];
      const ids = [...siteIds];
      await db.query(
        `DELETE FROM site_exclusions WHERE auto AND (${LAPSED}) AND site_id IN (SELECT site_id FROM site_auto_own_visits WHERE site_id = ANY($1))`,
        [ids],
      );
      const { rows } = await db.query(
        `INSERT INTO site_exclusions (id, site_id, kind, value, auto, seen_at)
         SELECT gen_random_uuid()::text, a.site_id, $2, $3, true, now()
         FROM site_auto_own_visits a WHERE a.site_id = ANY($1)
         ON CONFLICT (site_id, kind, value) DO UPDATE SET seen_at = now() WHERE site_exclusions.auto
         RETURNING site_id`,
        [ids, e.kind, e.value],
      );
      return rows.map((r) => String(r.site_id));
    },
  };
}
