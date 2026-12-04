import type { AccessToken, AccessTokenStore, Scope } from "./types";

/** The slice of pg.Pool / pg.Client the adapter needs, so the package has no hard dependency on `pg`. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }>;
}

/** last_used_at is written at most this often per token, so busy tokens do not write on every request. */
const TOUCH_INTERVAL = "1 minute";

const COLUMNS = "id, workspace_id, created_by, name, site_ids, scopes, display_prefix, created_at, expires_at, last_used_at, revoked_at";
const date = (v: unknown): Date | null => (v == null ? null : new Date(v as string));

function toToken(r: Record<string, any>): AccessToken {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    createdBy: r.created_by,
    name: r.name,
    siteIds: r.site_ids,
    scopes: r.scopes as Scope[],
    displayPrefix: r.display_prefix,
    createdAt: new Date(r.created_at),
    expiresAt: date(r.expires_at),
    lastUsedAt: date(r.last_used_at),
    revokedAt: date(r.revoked_at),
  };
}

/** Postgres adapter for db/postgres/005_access_tokens.sql. */
export function createPostgresTokenStore(db: Queryable): AccessTokenStore {
  return {
    async insert(t) {
      await db.query(
        `INSERT INTO access_tokens (id, workspace_id, created_by, name, site_ids, scopes, display_prefix, secret_hash, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [t.id, t.workspaceId, t.createdBy, t.name, t.siteIds, t.scopes, t.displayPrefix, t.secretHash, t.createdAt, t.expiresAt],
      );
    },

    async findBySecretHash(hash) {
      const { rows } = await db.query(`SELECT ${COLUMNS}, secret_hash FROM access_tokens WHERE secret_hash = $1`, [hash]);
      const r = rows[0];
      return r ? { ...toToken(r), secretHash: r.secret_hash } : null;
    },

    async listForWorkspace(workspaceId) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM access_tokens WHERE workspace_id = $1 ORDER BY created_at DESC, id`, [workspaceId]);
      return rows.map(toToken);
    },

    async revoke(workspaceId, tokenId, at) {
      const { rows } = await db.query(
        "UPDATE access_tokens SET revoked_at = $3 WHERE id = $2 AND workspace_id = $1 AND revoked_at IS NULL RETURNING id",
        [workspaceId, tokenId, at],
      );
      return rows.length === 1;
    },

    async touch(tokenId, at) {
      await db.query(
        `UPDATE access_tokens SET last_used_at = $2
         WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < $2::timestamptz - interval '${TOUCH_INTERVAL}')`,
        [tokenId, at],
      );
    },
  };
}
