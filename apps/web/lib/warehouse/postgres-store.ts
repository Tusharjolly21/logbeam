import type { Db } from "../db";
import type { WarehouseExport, WarehouseStore } from "./types";

const COLUMNS = "site_id, provider, location, bucket, prefix, format, access_key_id, secret_sealed, created_at, to_char(last_exported_day, 'YYYY-MM-DD') AS last_exported_day, last_run_at, last_error";

const toExport = (r: Record<string, any>): WarehouseExport => ({
  siteId: r.site_id,
  provider: r.provider,
  location: r.location,
  bucket: r.bucket,
  prefix: r.prefix,
  format: r.format,
  accessKeyId: r.access_key_id,
  secretSealed: r.secret_sealed,
  createdAt: new Date(r.created_at),
  lastExportedDay: r.last_exported_day ?? null,
  lastRunAt: r.last_run_at ? new Date(r.last_run_at) : null,
  lastError: r.last_error ?? null,
});

/** Table from db/postgres/031_warehouse_exports.sql. Every statement is parameterized. */
export function createPostgresWarehouseStore(db: Pick<Db, "query">): WarehouseStore {
  return {
    async get(siteId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_warehouse_exports WHERE site_id = $1`, [siteId]);
      return rows[0] ? toExport(rows[0]) : null;
    },
    async listAll() {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_warehouse_exports ORDER BY site_id`);
      return rows.map(toExport);
    },
    async save(siteId, d, secretSealed) {
      const { rows } = await db.query(
        `INSERT INTO site_warehouse_exports (site_id, provider, location, bucket, prefix, format, access_key_id, secret_sealed)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (site_id) DO UPDATE SET
           last_exported_day = CASE
             WHEN (site_warehouse_exports.provider, site_warehouse_exports.location, site_warehouse_exports.bucket, site_warehouse_exports.prefix, site_warehouse_exports.format)
                  = (EXCLUDED.provider, EXCLUDED.location, EXCLUDED.bucket, EXCLUDED.prefix, EXCLUDED.format)
             THEN site_warehouse_exports.last_exported_day END,
           provider = EXCLUDED.provider, location = EXCLUDED.location, bucket = EXCLUDED.bucket,
           prefix = EXCLUDED.prefix, format = EXCLUDED.format, access_key_id = EXCLUDED.access_key_id,
           secret_sealed = EXCLUDED.secret_sealed, last_error = NULL
         RETURNING ${COLUMNS}`,
        [siteId, d.provider, d.location, d.bucket, d.prefix, d.format, d.accessKeyId, secretSealed],
      );
      return toExport(rows[0]!);
    },
    // Never moves backwards, so an overlapping run that finishes an older day cannot undo a newer one.
    async markExported(siteId, day, at) {
      await db.query(
        `UPDATE site_warehouse_exports SET last_exported_day = GREATEST(COALESCE(last_exported_day, $2::date), $2::date), last_run_at = $3, last_error = NULL WHERE site_id = $1`,
        [siteId, day, at],
      );
    },
    async markFailed(siteId, error, at) {
      await db.query("UPDATE site_warehouse_exports SET last_run_at = $2, last_error = $3 WHERE site_id = $1", [siteId, at, error]);
    },
    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_warehouse_exports WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },
  };
}
