import type { AuthStore, Role, StoredUser, User, Workspace } from "./types";

const verifiedAt = (v: unknown): Date | null => (v == null ? null : new Date(v as string | Date));

/** The slice of pg.Pool / pg.Client the adapter needs, so the package has no hard dependency on `pg`. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }>;
}

const toUser = (r: Record<string, any>): User => ({ id: r.id, email: r.email, name: r.name ?? null, emailVerifiedAt: verifiedAt(r.email_verified_at) });

const toWorkspace = (r: Record<string, any>): Workspace => ({ id: r.id, name: r.name, role: r.role as Role });

/** Postgres adapter for the tables in db/postgres/001_auth.sql. */
export function createPostgresStore(db: Queryable): AuthStore {
  return {
    async findUserByEmail(email) {
      const { rows } = await db.query("SELECT id, email, name, password_hash, email_verified_at FROM users WHERE lower(email) = lower($1)", [email]);
      const r = rows[0];
      return r ? ({ ...toUser(r), passwordHash: r.password_hash } satisfies StoredUser) : null;
    },

    async findUserById(id): Promise<User | null> {
      const { rows } = await db.query("SELECT id, email, name, email_verified_at FROM users WHERE id = $1", [id]);
      return rows[0] ? toUser(rows[0]) : null;
    },

    // One statement, so the user, workspace and owner membership are created together or not at all.
    // ON CONFLICT on the unique lower(email) index makes a duplicate sign-up insert nothing.
    async createUserWithWorkspace(user, workspace) {
      const { rows } = await db.query(
        `WITH u AS (
           INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING RETURNING id
         ), w AS (
           INSERT INTO workspaces (id, name) SELECT $4, $5 FROM u RETURNING id
         ), m AS (
           INSERT INTO memberships (workspace_id, user_id, role) SELECT w.id, u.id, 'owner' FROM w, u
         )
         SELECT count(*)::int AS created FROM u`,
        [user.id, user.email, user.passwordHash, workspace.id, workspace.name],
      );
      return rows[0]?.created === 1;
    },

    async createUser(user) {
      const { rows } = await db.query(
        `INSERT INTO users (id, email, password_hash, email_verified_at) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING RETURNING id`,
        [user.id, user.email, user.passwordHash, user.emailVerifiedAt],
      );
      return rows.length === 1;
    },

    // One statement, so the workspace never exists without its owner.
    async createWorkspaceFor(userId, workspace) {
      await db.query(
        `WITH w AS (INSERT INTO workspaces (id, name) VALUES ($1, $2) RETURNING id)
         INSERT INTO memberships (workspace_id, user_id, role) SELECT w.id, $3, 'owner' FROM w`,
        [workspace.id, workspace.name, userId],
      );
    },

    async listWorkspacesFor(userId) {
      const { rows } = await db.query(
        `SELECT w.id, w.name, m.role FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
         WHERE m.user_id = $1 ORDER BY w.created_at, w.id`,
        [userId],
      );
      return rows.map(toWorkspace);
    },

    async findWorkspace(workspaceId, userId) {
      const { rows } = await db.query(
        `SELECT w.id, w.name, m.role FROM workspaces w JOIN memberships m ON m.workspace_id = w.id
         WHERE w.id = $1 AND m.user_id = $2`,
        [workspaceId, userId],
      );
      return rows[0] ? toWorkspace(rows[0]) : null;
    },

    async firstWorkspaceFor(userId) {
      const { rows } = await db.query(
        `SELECT w.id, w.name, m.role FROM memberships m JOIN workspaces w ON w.id = m.workspace_id
         WHERE m.user_id = $1 ORDER BY w.created_at, w.id LIMIT 1`,
        [userId],
      );
      return rows[0] ? toWorkspace(rows[0]) : null;
    },

    async saveSession(s) {
      await db.query("INSERT INTO sessions (token_hash, user_id, workspace_id, expires_at) VALUES ($1, $2, $3, $4)", [
        s.tokenHash, s.userId, s.workspaceId, s.expiresAt,
      ]);
    },

    async findSession(tokenHash) {
      const { rows } = await db.query("SELECT token_hash, user_id, workspace_id, expires_at FROM sessions WHERE token_hash = $1", [tokenHash]);
      const r = rows[0];
      return r ? { tokenHash: r.token_hash, userId: r.user_id, workspaceId: r.workspace_id, expiresAt: new Date(r.expires_at) } : null;
    },

    async deleteSession(tokenHash) {
      await db.query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    },

    async moveSession(tokenHash, workspaceId) {
      await db.query("UPDATE sessions SET workspace_id = $2 WHERE token_hash = $1", [tokenHash, workspaceId]);
    },
  
    async saveAuthToken(t) {
      await db.query("INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, $4)", [
        t.tokenHash, t.userId, t.purpose, t.expiresAt,
      ]);
    },

    // DELETE ... RETURNING makes use-once atomic: of two racing requests, only one gets the row back.
    // Expired rows are deleted too, but only a live one is returned.
    async consumeAuthToken(tokenHash, purpose, now) {
      const { rows } = await db.query(
        "DELETE FROM auth_tokens WHERE token_hash = $1 AND purpose = $2 RETURNING user_id, expires_at",
        [tokenHash, purpose],
      );
      const r = rows[0];
      return r && new Date(r.expires_at).getTime() > now.getTime() ? { userId: r.user_id } : null;
    },

    async deleteAuthTokens(userId, purpose) {
      await db.query("DELETE FROM auth_tokens WHERE user_id = $1 AND purpose = $2", [userId, purpose]);
    },

    // One statement, so the new password never coexists with sessions opened under the old one.
    async setPasswordAndRevokeSessions(userId, passwordHash) {
      await db.query(
        `WITH u AS (UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id)
         DELETE FROM sessions WHERE user_id IN (SELECT id FROM u)`,
        [userId, passwordHash],
      );
    },

    async listWorkspaceAdmins(workspaceId) {
      const { rows } = await db.query(
        `SELECT u.id, u.email, u.name, u.email_verified_at FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.workspace_id = $1 AND m.role IN ('owner', 'admin') ORDER BY u.created_at, u.id`,
        [workspaceId],
      );
      return rows.map(toUser);
    },

    async markEmailVerified(userId, at) {
      await db.query("UPDATE users SET email_verified_at = $2 WHERE id = $1 AND email_verified_at IS NULL", [userId, at]);
    },

    async memberCount(workspaceId) {
      const { rows } = await db.query("SELECT count(*)::int AS n FROM memberships WHERE workspace_id = $1", [workspaceId]);
      return rows[0]?.n ?? 0;
    },

    async setName(userId, name) {
      await db.query("UPDATE users SET name = $2 WHERE id = $1", [userId, name]);
    },

    // One statement, so a member who joins a workspace mid-way cannot be left in one with no
    // owner: the check and both deletes see the same snapshot. Workspace rows cascade to their
    // sites, subscriptions and invitations; the user row cascades to memberships, sessions and tokens.
    async deleteUser(userId) {
      const { rows } = await db.query(
        `WITH owned AS (
           SELECT workspace_id FROM memberships WHERE user_id = $1 AND role = 'owner'
         ), shared AS (
           SELECT 1 FROM memberships m JOIN owned o ON o.workspace_id = m.workspace_id WHERE m.user_id <> $1 LIMIT 1
         ), dw AS (
           DELETE FROM workspaces WHERE id IN (SELECT workspace_id FROM owned) AND NOT EXISTS (SELECT 1 FROM shared) RETURNING id
         ), du AS (
           DELETE FROM users WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM shared) RETURNING id
         )
         SELECT (SELECT count(*)::int FROM du) AS deleted, ARRAY(SELECT id FROM dw) AS workspace_ids`,
        [userId],
      );
      const r = rows[0];
      return r?.deleted === 1 ? { deletedWorkspaceIds: (r.workspace_ids as string[]).sort() } : null;
    },
  };
}
