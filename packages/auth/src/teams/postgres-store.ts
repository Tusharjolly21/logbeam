import type { Queryable } from "../postgres-store";
import type { Role } from "../types";
import type { Invite, InviteLimits, InviteRole, SaveInviteResult, StoredInvite, TeamStore } from "./types";

const toInvite = (r: Record<string, any>): Invite => ({
  id: r.id,
  workspaceId: r.workspace_id,
  email: r.email,
  role: r.role as InviteRole,
  invitedBy: r.invited_by ?? null,
  createdAt: new Date(r.created_at),
  expiresAt: new Date(r.expires_at),
});

const INVITE_COLUMNS = "id, workspace_id, email, role, invited_by, created_at, expires_at";

/** Postgres adapter for memberships and db/postgres/019_teams.sql. */
export function createPostgresTeamStore(db: Queryable): TeamStore {
  return {
    async listMembers(workspaceId) {
      const { rows } = await db.query(
        `SELECT u.id, u.email, u.name, m.role, m.created_at FROM memberships m JOIN users u ON u.id = m.user_id
         WHERE m.workspace_id = $1 ORDER BY (m.role = 'owner') DESC, m.created_at, u.id`,
        [workspaceId],
      );
      return rows.map((r) => ({ userId: r.id, email: r.email, name: r.name ?? null, role: r.role as Role, joinedAt: new Date(r.created_at) }));
    },

    async listInvites(workspaceId) {
      const { rows } = await db.query(
        `SELECT ${INVITE_COLUMNS} FROM workspace_invites WHERE workspace_id = $1 ORDER BY created_at DESC, id`,
        [workspaceId],
      );
      return rows.map(toInvite);
    },

    // db/postgres/039_invite_save.sql counts and saves under a per-workspace lock. now() in the
    // query text keeps a caching pool (Cloudflare Hyperdrive) from treating it as a cacheable read.
    async saveInvite(i: StoredInvite, limits: InviteLimits) {
      const { rows } = await db.query(
        `SELECT workspace_invite_save($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS result, now() AS checked_at`,
        [i.id, i.workspaceId, i.email, i.role, i.tokenHash, i.invitedBy, i.createdAt, i.expiresAt, limits.seatLimit, limits.maxOpen],
      );
      const result = rows[0]?.result;
      if (result !== "saved" && result !== "no_seats" && result !== "too_many_invites") throw new Error(`workspace_invite_save returned ${String(result)}`);
      return result as SaveInviteResult;
    },

    async deleteInvite(workspaceId, inviteId) {
      const { rows } = await db.query("DELETE FROM workspace_invites WHERE workspace_id = $1 AND id = $2 RETURNING id", [workspaceId, inviteId]);
      return rows.length > 0;
    },

    async findInviteByTokenHash(tokenHash) {
      const { rows } = await db.query(
        `SELECT i.id, i.workspace_id, i.email, i.role, i.invited_by, i.created_at, i.expires_at, i.token_hash, w.name AS workspace_name,
                u.email AS invited_by_email, u.name AS invited_by_name
         FROM workspace_invites i JOIN workspaces w ON w.id = i.workspace_id LEFT JOIN users u ON u.id = i.invited_by
         WHERE i.token_hash = $1`,
        [tokenHash],
      );
      const r = rows[0];
      return r ? { ...toInvite(r), tokenHash: r.token_hash, workspaceName: r.workspace_name, invitedByEmail: r.invited_by_email ?? null, invitedByName: r.invited_by_name ?? null } : null;
    },

    // One statement: of two racing requests only one deletes the row, and only that one adds the
    // membership. An expired row is deleted too, but adds nobody.
    async acceptInvite(tokenHash, userId, now) {
      const { rows } = await db.query(
        `WITH inv AS (
           DELETE FROM workspace_invites WHERE token_hash = $1 RETURNING workspace_id, role, expires_at
         ), m AS (
           INSERT INTO memberships (workspace_id, user_id, role)
           SELECT workspace_id, $2, role FROM inv WHERE expires_at > $3
           ON CONFLICT (workspace_id, user_id) DO NOTHING
         )
         SELECT workspace_id, role FROM inv WHERE expires_at > $3`,
        [tokenHash, userId, now],
      );
      const r = rows[0];
      return r ? { workspaceId: r.workspace_id, role: r.role as InviteRole } : null;
    },

    async setRole(workspaceId, userId, role) {
      const { rows } = await db.query(
        "UPDATE memberships SET role = $3 WHERE workspace_id = $1 AND user_id = $2 AND role <> 'owner' RETURNING user_id",
        [workspaceId, userId, role],
      );
      return rows.length > 0;
    },

    async removeMember(workspaceId, userId) {
      const { rows } = await db.query(
        "DELETE FROM memberships WHERE workspace_id = $1 AND user_id = $2 AND role <> 'owner' RETURNING user_id",
        [workspaceId, userId],
      );
      return rows.length > 0;
    },

    // One UPDATE, so the workspace is never without an owner or with two.
    async transferOwnership(workspaceId, fromUserId, toUserId) {
      const { rows } = await db.query(
        `UPDATE memberships SET role = CASE WHEN user_id = $2 THEN 'admin' ELSE 'owner' END
         WHERE workspace_id = $1 AND user_id IN ($2, $3)
           AND EXISTS (SELECT 1 FROM memberships WHERE workspace_id = $1 AND user_id = $2 AND role = 'owner')
           AND EXISTS (SELECT 1 FROM memberships WHERE workspace_id = $1 AND user_id = $3 AND role <> 'owner')
         RETURNING user_id`,
        [workspaceId, fromUserId, toUserId],
      );
      return rows.length === 2;
    },
  };
}
