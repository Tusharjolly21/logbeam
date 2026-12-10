import type { Db } from "../db";
import type { SearchConsoleConnection, SearchConsoleStore } from "./types";

const COLUMNS = "site_id, google_email, refresh_sealed, property, connected_by, connected_at, broken_at, broken_reason";

const toConnection = (r: Record<string, any>): SearchConsoleConnection => ({
  siteId: r.site_id,
  googleEmail: r.google_email,
  refreshSealed: r.refresh_sealed,
  property: r.property ?? null,
  connectedBy: r.connected_by ?? null,
  connectedAt: new Date(r.connected_at),
  brokenAt: r.broken_at ? new Date(r.broken_at) : null,
  brokenReason: r.broken_reason ?? null,
});

/** Table site_search_console (db/postgres/035_search_console.sql). Every statement is parameterized. */
export function createPostgresSearchConsoleStore(db: Pick<Db, "query">): SearchConsoleStore {
  return {
    async get(siteId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM site_search_console WHERE site_id = $1`, [siteId]);
      return rows[0] ? toConnection(rows[0]) : null;
    },
    async save(siteId, c) {
      const { rows } = await db.query(
        `INSERT INTO site_search_console (site_id, google_email, refresh_sealed, property, connected_by)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (site_id) DO UPDATE SET
           google_email = EXCLUDED.google_email, refresh_sealed = EXCLUDED.refresh_sealed, property = EXCLUDED.property,
           connected_by = EXCLUDED.connected_by, connected_at = now(), broken_at = NULL, broken_reason = NULL
         RETURNING ${COLUMNS}`,
        [siteId, c.googleEmail, c.refreshSealed, c.property, c.connectedBy],
      );
      return toConnection(rows[0]!);
    },
    async setProperty(siteId, property) {
      const { rows } = await db.query("UPDATE site_search_console SET property = $2 WHERE site_id = $1 RETURNING site_id", [siteId, property]);
      return rows.length === 1;
    },
    async markBroken(siteId, reason, at) {
      // Keeps the first time it broke, so the page can say since when.
      await db.query("UPDATE site_search_console SET broken_at = COALESCE(broken_at, $2), broken_reason = $3 WHERE site_id = $1", [siteId, at, reason.slice(0, 300)]);
    },
    async remove(siteId) {
      const { rows } = await db.query("DELETE FROM site_search_console WHERE site_id = $1 RETURNING site_id", [siteId]);
      return rows.length === 1;
    },
  };
}

export function createMemorySearchConsoleStore(): SearchConsoleStore & { rows: Map<string, SearchConsoleConnection> } {
  const rows = new Map<string, SearchConsoleConnection>();
  return {
    rows,
    async get(siteId) {
      return rows.get(siteId) ?? null;
    },
    async save(siteId, c) {
      const row: SearchConsoleConnection = { siteId, ...c, connectedAt: new Date(), brokenAt: null, brokenReason: null };
      rows.set(siteId, row);
      return row;
    },
    async setProperty(siteId, property) {
      const r = rows.get(siteId);
      if (r) r.property = property;
      return !!r;
    },
    async markBroken(siteId, reason, at) {
      const r = rows.get(siteId);
      if (r) Object.assign(r, { brokenAt: r.brokenAt ?? at, brokenReason: reason.slice(0, 300) });
    },
    async remove(siteId) {
      return rows.delete(siteId);
    },
  };
}
