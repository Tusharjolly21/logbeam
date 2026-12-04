import type { AuthStore, Role, StoredUser, User, Workspace } from "./types";

/** The slice of pg.Pool / pg.Client the adapter needs, so the package has no hard dependency on `pg`. */
export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, any>[] }>;
}

const toWorkspace = (r: Record<string, any>): Workspace => ({ id: r.id, name: r.name, role: r.role as Role });

/** Postgres adapter for the tables in db/postgres/001_auth.sql. */
export function createPostgresStore(db: Queryable): AuthStore {
  return {
    async findUserByEmail(email) {
      const { rows } = await db.query("SELECT id, email, password_hash FROM users WHERE lower(email) = lower($1)", [email]);
      const r = rows[0];
      return r ? ({ id: r.id, email: r.email, passwordHash: r.password_hash } satisfies StoredUser) : null;
    },

    async findUserById(id): Promise<User | null> {
      const { rows } = await db.query("SELECT id, email FROM users WHERE id = $1", [id]);
      return rows[0] ? { id: rows[0].id, email: rows[0].email } : null;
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
  };
}
