export type Role = "owner" | "admin" | "viewer";

export interface User { id: string; email: string }
export interface Workspace { id: string; name: string; role: Role }

export interface StoredUser extends User { passwordHash: string }

export interface SessionRecord { tokenHash: string; userId: string; workspaceId: string; expiresAt: Date }

/** Persistence port. The Postgres adapter implements this; tests use the in-memory one. */
export interface AuthStore {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<User | null>;
  /** Creates user, a workspace named after them, and an owner membership atomically. Returns null if the email exists. */
  createUserWithWorkspace(user: StoredUser, workspace: { id: string; name: string }): Promise<boolean>;
  findWorkspace(workspaceId: string, userId: string): Promise<Workspace | null>;
  firstWorkspaceFor(userId: string): Promise<Workspace | null>;
  saveSession(s: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
}
