import type { AuthStore, AuthTokenRecord, SessionRecord, StoredUser, Workspace, Role, User } from "./types";
import type { InviteRole, Member, StoredInvite, TeamStore } from "./teams/types";

const publicUser = (u: StoredUser): User => ({ id: u.id, email: u.email, name: u.name ?? null, emailVerifiedAt: u.emailVerifiedAt });

interface MembershipRow { workspaceId: string; userId: string; role: Role; createdAt: Date }

/** The in-memory tables both stores share, like the Postgres tables do. */
interface MemoryTables {
  users: Map<string, StoredUser>;
  workspaces: Map<string, { id: string; name: string; createdAt: Date }>;
  memberships: MembershipRow[];
  sessions: Map<string, SessionRecord>;
  tokens: Map<string, AuthTokenRecord>;
  invites: Map<string, StoredInvite>;
}

/** Auth and teams stores over one set of in-memory tables. For tests and demo mode. */
export function createMemoryStores(): { auth: AuthStore; team: TeamStore } {
  const t: MemoryTables = { users: new Map(), workspaces: new Map(), memberships: [], sessions: new Map(), tokens: new Map(), invites: new Map() };
  return { auth: memoryAuthStore(t), team: memoryTeamStore(t) };
}

/** An auth store on its own, for tests that do not need teams. */
export function createMemoryStore(): AuthStore {
  return createMemoryStores().auth;
}

// Each workspace gets a strictly later creation time, so "oldest first" is stable within one millisecond.
let clock = 0;
const tick = () => new Date(Math.max(Date.now(), clock + 1)).getTime();
const nextDate = () => new Date((clock = tick()));

function memoryAuthStore(t: MemoryTables): AuthStore {
  const ws = (workspaceId: string, userId: string): Workspace | null => {
    const m = t.memberships.find((x) => x.workspaceId === workspaceId && x.userId === userId);
    const w = t.workspaces.get(workspaceId);
    return m && w ? { id: w.id, name: w.name, role: m.role } : null;
  };
  const emailTaken = (email: string) => [...t.users.values()].some((u) => u.email.toLowerCase() === email.toLowerCase());
  const workspacesOf = (userId: string) =>
    t.memberships
      .filter((m) => m.userId === userId)
      .map((m) => t.workspaces.get(m.workspaceId)!)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .map((w) => ws(w.id, userId)!);
  return {
    async findUserByEmail(email) {
      const u = [...t.users.values()].find((x) => x.email.toLowerCase() === email.toLowerCase());
      return u ? { ...u } : null;
    },
    async findUserById(id): Promise<User | null> {
      const u = t.users.get(id);
      return u ? publicUser(u) : null;
    },
    async createUserWithWorkspace(user, workspace) {
      if (emailTaken(user.email)) return false;
      t.users.set(user.id, { ...user });
      t.workspaces.set(workspace.id, { ...workspace, createdAt: nextDate() });
      t.memberships.push({ workspaceId: workspace.id, userId: user.id, role: "owner", createdAt: new Date() });
      return true;
    },
    async createUser(user) {
      if (emailTaken(user.email)) return false;
      t.users.set(user.id, { ...user });
      return true;
    },
    async createWorkspaceFor(userId, workspace) {
      t.workspaces.set(workspace.id, { ...workspace, createdAt: nextDate() });
      t.memberships.push({ workspaceId: workspace.id, userId, role: "owner", createdAt: new Date() });
    },
    async findWorkspace(workspaceId, userId) { return ws(workspaceId, userId); },
    async firstWorkspaceFor(userId) { return workspacesOf(userId)[0] ?? null; },
    async listWorkspacesFor(userId) { return workspacesOf(userId); },
    async saveSession(s) { t.sessions.set(s.tokenHash, s); },
    async findSession(h) { return t.sessions.get(h) ?? null; },
    async deleteSession(h) { t.sessions.delete(h); },
    async moveSession(h, workspaceId) {
      const s = t.sessions.get(h);
      if (s) t.sessions.set(h, { ...s, workspaceId });
    },
    async saveAuthToken(tok) { t.tokens.set(tok.tokenHash, tok); },
    async consumeAuthToken(tokenHash, purpose, now) {
      const tok = t.tokens.get(tokenHash);
      if (!tok || tok.purpose !== purpose) return null;
      t.tokens.delete(tokenHash);
      return tok.expiresAt.getTime() > now.getTime() ? { userId: tok.userId } : null;
    },
    async deleteAuthTokens(userId, purpose) {
      for (const [h, tok] of t.tokens) if (tok.userId === userId && tok.purpose === purpose) t.tokens.delete(h);
    },
    async setPasswordAndRevokeSessions(userId, passwordHash) {
      const u = t.users.get(userId);
      if (u) t.users.set(userId, { ...u, passwordHash });
      for (const [h, s] of t.sessions) if (s.userId === userId) t.sessions.delete(h);
    },
    async listWorkspaceAdmins(workspaceId) {
      return t.memberships
        .filter((m) => m.workspaceId === workspaceId && (m.role === "owner" || m.role === "admin"))
        .flatMap((m) => {
          const u = t.users.get(m.userId);
          return u ? [publicUser(u)] : [];
        });
    },
    async markEmailVerified(userId, at) {
      const u = t.users.get(userId);
      if (u && !u.emailVerifiedAt) t.users.set(userId, { ...u, emailVerifiedAt: at });
    },
    async memberCount(workspaceId) {
      return t.memberships.filter((m) => m.workspaceId === workspaceId).length;
    },
    async setName(userId, name) {
      const u = t.users.get(userId);
      if (u) t.users.set(userId, { ...u, name });
    },
    async deleteUser(userId) {
      if (!t.users.has(userId)) return null;
      const owned = t.memberships.filter((m) => m.userId === userId && m.role === "owner").map((m) => m.workspaceId);
      if (t.memberships.some((m) => owned.includes(m.workspaceId) && m.userId !== userId)) return null;
      for (const id of owned) t.workspaces.delete(id);
      for (const [id, i] of t.invites) if (owned.includes(i.workspaceId)) t.invites.delete(id);
      t.memberships = t.memberships.filter((m) => m.userId !== userId && !owned.includes(m.workspaceId));
      for (const [h, s] of t.sessions) if (s.userId === userId) t.sessions.delete(h);
      for (const [h, tok] of t.tokens) if (tok.userId === userId) t.tokens.delete(h);
      for (const i of t.invites.values()) if (i.invitedBy === userId) i.invitedBy = null;
      t.users.delete(userId);
      return { deletedWorkspaceIds: [...owned].sort() };
    },
  };
}

function memoryTeamStore(t: MemoryTables): TeamStore {
  const rank = (r: Role) => (r === "owner" ? 0 : 1);
  const publicInvite = ({ tokenHash: _, ...i }: StoredInvite) => ({ ...i });
  return {
    async listMembers(workspaceId) {
      return t.memberships
        .filter((m) => m.workspaceId === workspaceId)
        .sort((a, b) => rank(a.role) - rank(b.role) || a.createdAt.getTime() - b.createdAt.getTime())
        .flatMap((m): Member[] => {
          const u = t.users.get(m.userId);
          return u ? [{ userId: u.id, email: u.email, name: u.name ?? null, role: m.role, joinedAt: m.createdAt }] : [];
        });
    },
    async listInvites(workspaceId) {
      return [...t.invites.values()]
        .filter((i) => i.workspaceId === workspaceId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(publicInvite);
    },
    // Synchronous from count to save, so concurrent calls cannot interleave (the Postgres store locks).
    async saveInvite(invite, limits) {
      const lower = invite.email.toLowerCase();
      const others = [...t.invites.values()].filter((i) => i.workspaceId === invite.workspaceId && i.email.toLowerCase() !== lower);
      if (others.length >= limits.maxOpen) return "too_many_invites";
      const members = t.memberships.filter((m) => m.workspaceId === invite.workspaceId).length;
      const live = others.filter((i) => i.expiresAt.getTime() > invite.createdAt.getTime()).length;
      if (limits.seatLimit !== null && members + live + 1 > limits.seatLimit) return "no_seats";
      for (const [id, i] of t.invites) {
        if (i.workspaceId === invite.workspaceId && i.email.toLowerCase() === lower) t.invites.delete(id);
      }
      t.invites.set(invite.id, { ...invite });
      return "saved";
    },
    async deleteInvite(workspaceId, inviteId) {
      const i = t.invites.get(inviteId);
      if (!i || i.workspaceId !== workspaceId) return false;
      return t.invites.delete(inviteId);
    },
    async findInviteByTokenHash(tokenHash) {
      const i = [...t.invites.values()].find((x) => x.tokenHash === tokenHash);
      const w = i && t.workspaces.get(i.workspaceId);
      const by = i?.invitedBy ? t.users.get(i.invitedBy) : undefined;
      return i && w ? { ...i, workspaceName: w.name, invitedByEmail: by?.email ?? null, invitedByName: by?.name ?? null } : null;
    },
    async acceptInvite(tokenHash, userId, now) {
      const i = [...t.invites.values()].find((x) => x.tokenHash === tokenHash);
      if (!i) return null;
      t.invites.delete(i.id);
      if (i.expiresAt.getTime() <= now.getTime()) return null;
      if (!t.memberships.some((m) => m.workspaceId === i.workspaceId && m.userId === userId)) {
        t.memberships.push({ workspaceId: i.workspaceId, userId, role: i.role, createdAt: now });
      }
      return { workspaceId: i.workspaceId, role: i.role };
    },
    async setRole(workspaceId, userId, role: InviteRole) {
      const m = t.memberships.find((x) => x.workspaceId === workspaceId && x.userId === userId && x.role !== "owner");
      if (!m) return false;
      m.role = role;
      return true;
    },
    async removeMember(workspaceId, userId) {
      const i = t.memberships.findIndex((x) => x.workspaceId === workspaceId && x.userId === userId && x.role !== "owner");
      if (i < 0) return false;
      t.memberships.splice(i, 1);
      return true;
    },
    async transferOwnership(workspaceId, fromUserId, toUserId) {
      const from = t.memberships.find((x) => x.workspaceId === workspaceId && x.userId === fromUserId && x.role === "owner");
      const to = t.memberships.find((x) => x.workspaceId === workspaceId && x.userId === toUserId && x.role !== "owner");
      if (!from || !to) return false;
      from.role = "admin";
      to.role = "owner";
      return true;
    },
  };
}
