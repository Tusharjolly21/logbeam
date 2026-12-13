import type { Connection, OAuthClient, OAuthGrant, OAuthScope, OAuthStore, StoredToken, TokenKind } from "./types";

/** The slice of pg.Pool / pg.Client the adapter needs, so the package has no hard dependency on `pg`. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[]; rowCount?: number | null }>;
}

/** last_used_at is written at most this often per grant, so a busy connection does not write on every request. */
const TOUCH_INTERVAL = "1 minute";
const GRANT_COLUMNS = "g.id, g.client_id, g.workspace_id, g.user_id, g.site_ids, g.scopes, g.resource, g.created_at, g.last_used_at, g.revoked_at";
const date = (v: unknown): Date | null => (v == null ? null : new Date(v as string));

const toGrant = (r: Record<string, any>): OAuthGrant => ({
  id: r.id,
  clientId: r.client_id,
  workspaceId: r.workspace_id,
  userId: r.user_id,
  siteIds: r.site_ids,
  scopes: r.scopes as OAuthScope[],
  resource: r.resource,
  createdAt: new Date(r.created_at),
  lastUsedAt: date(r.last_used_at),
  revokedAt: date(r.revoked_at),
});

/** Postgres adapter for db/postgres/025_oauth.sql. Every statement is parameterized. */
export class PostgresOAuthStore implements OAuthStore {
  constructor(private readonly db: Queryable) {}

  async insertClient(c: OAuthClient) {
    await this.db.query("INSERT INTO oauth_clients (id, name, redirect_uris, created_at) VALUES ($1, $2, $3, $4)", [c.id, c.name, c.redirectUris, c.createdAt]);
  }

  async findClient(id: string): Promise<OAuthClient | null> {
    const { rows } = await this.db.query("SELECT id, name, redirect_uris, created_at FROM oauth_clients WHERE id = $1", [id]);
    const r = rows[0];
    return r ? { id: r.id, name: r.name, redirectUris: r.redirect_uris, createdAt: new Date(r.created_at) } : null;
  }

  async insertGrant(g: OAuthGrant) {
    await this.db.query(
      "INSERT INTO oauth_grants (id, client_id, workspace_id, user_id, site_ids, scopes, resource, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [g.id, g.clientId, g.workspaceId, g.userId, g.siteIds, g.scopes, g.resource, g.createdAt],
    );
  }

  async findGrant(id: string): Promise<OAuthGrant | null> {
    const { rows } = await this.db.query(`SELECT ${GRANT_COLUMNS} FROM oauth_grants g WHERE g.id = $1`, [id]);
    return rows[0] ? toGrant(rows[0]) : null;
  }

  async listConnections(workspaceId: string): Promise<Connection[]> {
    const { rows } = await this.db.query(
      `SELECT ${GRANT_COLUMNS}, c.name AS client_name, c.redirect_uris AS client_redirect_uris FROM oauth_grants g JOIN oauth_clients c ON c.id = g.client_id
       WHERE g.workspace_id = $1 AND g.revoked_at IS NULL
         AND EXISTS (SELECT 1 FROM oauth_tokens t WHERE t.grant_id = g.id AND t.kind IN ('access', 'refresh'))
       ORDER BY g.created_at DESC, g.id`,
      [workspaceId],
    );
    return rows.map((r) => ({ ...toGrant(r), clientName: r.client_name, clientRedirectUris: r.client_redirect_uris }));
  }

  async revokeGrant(workspaceId: string, grantId: string, at: Date): Promise<boolean> {
    const { rows } = await this.db.query("UPDATE oauth_grants SET revoked_at = $3 WHERE id = $2 AND workspace_id = $1 AND revoked_at IS NULL RETURNING id", [workspaceId, grantId, at]);
    return rows.length > 0;
  }

  async revokeGrantById(grantId: string, at: Date) {
    await this.db.query("UPDATE oauth_grants SET revoked_at = $2 WHERE id = $1 AND revoked_at IS NULL", [grantId, at]);
  }

  async touchGrant(grantId: string, at: Date) {
    await this.db.query(
      `UPDATE oauth_grants SET last_used_at = $2 WHERE id = $1 AND (last_used_at IS NULL OR last_used_at < $2::timestamptz - interval '${TOUCH_INTERVAL}')`,
      [grantId, at],
    );
  }

  async insertToken(t: StoredToken) {
    await this.db.query(
      "INSERT INTO oauth_tokens (hash, kind, grant_id, expires_at, used_at, redirect_uri, code_challenge) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [t.hash, t.kind, t.grantId, t.expiresAt, t.usedAt, t.redirectUri, t.codeChallenge],
    );
  }

  async findToken(hash: string): Promise<StoredToken | null> {
    const { rows } = await this.db.query("SELECT hash, kind, grant_id, expires_at, used_at, redirect_uri, code_challenge FROM oauth_tokens WHERE hash = $1", [hash]);
    const r = rows[0];
    return r
      ? { hash: r.hash, kind: r.kind as TokenKind, grantId: r.grant_id, expiresAt: new Date(r.expires_at), usedAt: date(r.used_at), redirectUri: r.redirect_uri, codeChallenge: r.code_challenge }
      : null;
  }

  async markUsed(hash: string, at: Date): Promise<boolean> {
    const { rows } = await this.db.query("UPDATE oauth_tokens SET used_at = $2 WHERE hash = $1 AND used_at IS NULL AND kind IN ('code', 'refresh') RETURNING hash", [hash, at]);
    return rows.length > 0;
  }

  async purge(before: Date): Promise<number> {
    const tokens = await this.db.query("DELETE FROM oauth_tokens WHERE expires_at < $1 RETURNING hash", [before]);
    const clients = await this.db.query(
      "DELETE FROM oauth_clients c WHERE c.created_at < $1 AND NOT EXISTS (SELECT 1 FROM oauth_grants g WHERE g.client_id = c.id) RETURNING id",
      [before],
    );
    return tokens.rows.length + clients.rows.length;
  }
}
