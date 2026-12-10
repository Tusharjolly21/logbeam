import type { CollectionMode, Site, SiteDirectory, SiteStore } from "./types";

/** The slice of pg.Pool the adapter needs. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }>;
}
export interface Pool extends Queryable {
  connect(): Promise<Queryable & { release(): void }>;
}

const COLS = "id, workspace_id, domain, name, public_key, mode, allowed_origins, timezone, created_at";
const toSite = (r: Record<string, any>): Site => ({
  id: r.id,
  workspaceId: r.workspace_id,
  domain: r.domain,
  name: r.name,
  publicKey: r.public_key,
  mode: r.mode as CollectionMode,
  allowedOrigins: r.allowed_origins,
  timezone: r.timezone,
  createdAt: new Date(r.created_at),
});

/** Postgres adapter for db/postgres/002_sites.sql. */
export function createPostgresSiteStore(db: Pool): SiteStore & SiteDirectory {
  return {
    // One transaction holding the workspace row lock, so concurrent creates cannot both pass the
    // count check. (A single statement would not work: its subqueries keep the pre-lock snapshot.)
    async insert(site, maxSites) {
      const c = await db.connect();
      try {
        await c.query("BEGIN");
        const ws = await c.query("SELECT id FROM workspaces WHERE id = $1 FOR UPDATE", [site.workspaceId]);
        if (ws.rows.length === 0) {
          await c.query("ROLLBACK");
          return "site_limit";
        }
        const { rows } = await c.query(
          `SELECT count(*)::int AS n, bool_or(lower(domain) = lower($2)) AS dup FROM sites WHERE workspace_id = $1`,
          [site.workspaceId, site.domain],
        );
        const result = rows[0]?.dup ? "domain_taken" : (rows[0]?.n ?? 0) >= maxSites ? "site_limit" : "created";
        if (result === "created") {
          await c.query(
            `INSERT INTO sites (id, workspace_id, domain, name, public_key, mode, allowed_origins, timezone)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [site.id, site.workspaceId, site.domain, site.name, site.publicKey, site.mode, site.allowedOrigins, site.timezone],
          );
        }
        await c.query("COMMIT");
        return result;
      } catch (e) {
        await c.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },

    async listForWorkspace(ws) {
      const { rows } = await db.query(`SELECT ${COLS} FROM sites WHERE workspace_id = $1 ORDER BY created_at, id`, [ws]);
      return rows.map(toSite);
    },

    async get(ws, id) {
      const { rows } = await db.query(`SELECT ${COLS} FROM sites WHERE workspace_id = $1 AND id = $2`, [ws, id]);
      return rows[0] ? toSite(rows[0]) : null;
    },

    async getByPublicKey(key) {
      const { rows } = await db.query(`SELECT ${COLS} FROM sites WHERE public_key = $1`, [key]);
      return rows[0] ? toSite(rows[0]) : null;
    },

    async getById(id) {
      const { rows } = await db.query(`SELECT ${COLS} FROM sites WHERE id = $1`, [id]);
      return rows[0] ? toSite(rows[0]) : null;
    },

    async getWorkspaceIdForSite(id) {
      const { rows } = await db.query("SELECT workspace_id FROM sites WHERE id = $1", [id]);
      return rows[0]?.workspace_id ?? null;
    },

    async listSiteIds(ws) {
      const { rows } = await db.query("SELECT id FROM sites WHERE workspace_id = $1 ORDER BY created_at, id", [ws]);
      return rows.map((r) => r.id as string);
    },

    async listAllSites() {
      const { rows } = await db.query("SELECT id, workspace_id FROM sites ORDER BY workspace_id, id");
      return rows.map((r) => ({ id: r.id as string, workspaceId: r.workspace_id as string }));
    },

    async updateSettings(ws, id, p) {
      const { rows } = await db.query(
        "UPDATE sites SET name = $3, mode = $4, allowed_origins = $5, timezone = COALESCE($6, timezone) WHERE workspace_id = $1 AND id = $2 RETURNING id",
        [ws, id, p.name, p.mode, p.allowedOrigins, p.timezone ?? null],
      );
      return rows.length === 1;
    },

    async setTimeZone(ws, id, timezone) {
      const { rows } = await db.query("UPDATE sites SET timezone = $3 WHERE workspace_id = $1 AND id = $2 RETURNING id", [ws, id, timezone]);
      return rows.length === 1;
    },

    async delete(ws, id) {
      const { rows } = await db.query("DELETE FROM sites WHERE workspace_id = $1 AND id = $2 RETURNING id", [ws, id]);
      return rows.length === 1;
    },
  };
}
