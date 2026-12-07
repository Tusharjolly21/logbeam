import type { AuthStore, AuthTokenRecord, SessionRecord, StoredUser, Workspace, Role, User } from "./types";

const publicUser = (u: StoredUser): User => ({ id: u.id, email: u.email, emailVerifiedAt: u.emailVerifiedAt });

export function createMemoryStore(): AuthStore {
  const users = new Map<string, StoredUser>();
  const workspaces = new Map<string, { id: string; name: string }>();
  const memberships: { workspaceId: string; userId: string; role: Role }[] = [];
  const sessions = new Map<string, SessionRecord>();
  const tokens = new Map<string, AuthTokenRecord>();
  const ws = (workspaceId: string, userId: string): Workspace | null => {
    const m = memberships.find((x) => x.workspaceId === workspaceId && x.userId === userId);
    const w = workspaces.get(workspaceId);
    return m && w ? { id: w.id, name: w.name, role: m.role } : null;
  };
  return {
    async findUserByEmail(email) {
      const u = [...users.values()].find((x) => x.email.toLowerCase() === email.toLowerCase());
      return u ? { ...u } : null;
    },
    async findUserById(id): Promise<User | null> {
      const u = users.get(id);
      return u ? publicUser(u) : null;
    },
    async createUserWithWorkspace(user, workspace) {
      if ([...users.values()].some((u) => u.email.toLowerCase() === user.email.toLowerCase())) return false;
      users.set(user.id, { ...user });
      workspaces.set(workspace.id, workspace);
      memberships.push({ workspaceId: workspace.id, userId: user.id, role: "owner" });
      return true;
    },
    async findWorkspace(workspaceId, userId) { return ws(workspaceId, userId); },
    async firstWorkspaceFor(userId) {
      const m = memberships.find((x) => x.userId === userId);
      return m ? ws(m.workspaceId, userId) : null;
    },
    async saveSession(s) { sessions.set(s.tokenHash, s); },
    async findSession(h) { return sessions.get(h) ?? null; },
    async deleteSession(h) { sessions.delete(h); },
    async saveAuthToken(t) { tokens.set(t.tokenHash, t); },
    async consumeAuthToken(tokenHash, purpose, now) {
      const t = tokens.get(tokenHash);
      if (!t || t.purpose !== purpose) return null;
      tokens.delete(tokenHash);
      return t.expiresAt.getTime() > now.getTime() ? { userId: t.userId } : null;
    },
    async deleteAuthTokens(userId, purpose) {
      for (const [h, t] of tokens) if (t.userId === userId && t.purpose === purpose) tokens.delete(h);
    },
    async setPasswordAndRevokeSessions(userId, passwordHash) {
      const u = users.get(userId);
      if (u) users.set(userId, { ...u, passwordHash });
      for (const [h, s] of sessions) if (s.userId === userId) sessions.delete(h);
    },
    async listWorkspaceAdmins(workspaceId) {
      return memberships
        .filter((m) => m.workspaceId === workspaceId && (m.role === "owner" || m.role === "admin"))
        .flatMap((m) => {
          const u = users.get(m.userId);
          return u ? [publicUser(u)] : [];
        });
    },
    async markEmailVerified(userId, at) {
      const u = users.get(userId);
      if (u && !u.emailVerifiedAt) users.set(userId, { ...u, emailVerifiedAt: at });
    },
  };
}
