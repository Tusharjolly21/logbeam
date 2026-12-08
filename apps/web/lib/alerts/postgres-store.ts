import type { Db } from "../db";
import { MAX_ALERTS_PER_SITE, type AlertStore, type TrafficAlert } from "./types";

const COLUMNS = "id, site_id, kind, threshold, channel, target_sealed, target_hint, secret_sealed, created_at, last_fired_at";

const toAlert = (r: Record<string, any>): TrafficAlert => ({
  id: r.id,
  siteId: r.site_id,
  kind: r.kind,
  threshold: Number(r.threshold),
  channel: r.channel,
  targetSealed: r.target_sealed,
  targetHint: r.target_hint,
  secretSealed: r.secret_sealed,
  createdAt: new Date(r.created_at),
  lastFiredAt: r.last_fired_at ? new Date(r.last_fired_at) : null,
});

/** Table from db/postgres/030_traffic_alerts.sql. Every statement is parameterized. */
export function createPostgresAlertStore(db: Pick<Db, "query">, max = MAX_ALERTS_PER_SITE): AlertStore {
  return {
    async list(siteId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_alerts WHERE site_id = $1 ORDER BY created_at, id`, [siteId]);
      return rows.map(toAlert);
    },
    async listAll() {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_alerts ORDER BY site_id, created_at, id`);
      return rows.map(toAlert);
    },
    // Inserts only under the limit, in one statement. Two adds racing at the limit can both pass; the cap only bounds the job's work.
    async add(siteId, a) {
      const { rows } = await db.query(
        `INSERT INTO site_alerts (id, site_id, kind, threshold, channel, target_sealed, target_hint, secret_sealed)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8 WHERE (SELECT count(*) FROM site_alerts WHERE site_id = $2) < $9
         RETURNING ${COLUMNS}`,
        [crypto.randomUUID(), siteId, a.kind, a.threshold, a.channel, a.targetSealed, a.targetHint, a.secretSealed, max],
      );
      return rows[0] ? { ok: true, alert: toAlert(rows[0]) } : { ok: false, error: "limit" };
    },
    async markFired(id, at, previous) {
      const { rows } = await db.query("UPDATE site_alerts SET last_fired_at = $2 WHERE id = $1 AND last_fired_at IS NOT DISTINCT FROM $3 RETURNING id", [id, at, previous]);
      return rows.length === 1;
    },
    async remove(siteId, id) {
      const { rows } = await db.query("DELETE FROM site_alerts WHERE site_id = $1 AND id = $2 RETURNING id", [siteId, id]);
      return rows.length === 1;
    },
  };
}
