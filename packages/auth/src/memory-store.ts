import type { AuthStore, SessionRecord, StoredUser, Workspace, Role, User } from "./types";

export function createMemoryStore(): AuthStore {
  const users = new Map<string, StoredUser>();
  const workspaces = new Map<string, { id: string; name: string }>();
  const memberships: { workspaceId: string; userId: string; role: Role }[] = [];
  const sessions = new Map<string, SessionRecord>();
  const ws = (workspaceId: string, userId: string): Workspace | null => {
    const m = memberships.find((x) => x.workspaceId === workspaceId && x.userId === userId);
    const w = workspaces.get(workspaceId);
    return m && w ? { id: w.id, name: w.name, role: m.role } : null;
  };
  return {
    async findUserByEmail(email) {
      return [...users.values()].find((u) => u.email.toLowerCase() === email.toLowerCase()) ?? null;
    },
    async findUserById(id): Promise<User | null> {
      const u = users.get(id);
      return u ? { id: u.id, email: u.email } : null;
    },
    async createUserWithWorkspace(user, workspace) {
      if ([...users.values()].some((u) => u.email.toLowerCase() === user.email.toLowerCase())) return false;
      users.set(user.id, user);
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
  };
}
