export type Role = "owner" | "admin" | "viewer";

export interface User {
  id: string;
  email: string;
  /** Display name from the account page. Null until set. */
  name?: string | null;
  /** When the user proved they read this address (verification link or password reset). Null until then. */
  emailVerifiedAt: Date | null;
}
export interface Workspace { id: string; name: string; role: Role }

export interface StoredUser extends User { passwordHash: string }

/** Single-use emailed tokens. Only a SHA-256 hash is stored. */
export type AuthTokenPurpose = "password_reset" | "email_verification";
export interface AuthTokenRecord { tokenHash: string; userId: string; purpose: AuthTokenPurpose; expiresAt: Date }

export interface SessionRecord { tokenHash: string; userId: string; workspaceId: string; expiresAt: Date }

/** Persistence port. The Postgres adapter implements this; tests use the in-memory one. */
export interface AuthStore {
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<User | null>;
  /** Creates user, a workspace named after them, and an owner membership atomically. Returns null if the email exists. */
  createUserWithWorkspace(user: StoredUser, workspace: { id: string; name: string }): Promise<boolean>;
  /** Creates a user with no workspace (someone joining through an invitation). Returns false if the email exists. */
  createUser(user: StoredUser): Promise<boolean>;
  /** Creates a workspace owned by an existing user. */
  createWorkspaceFor(userId: string, workspace: { id: string; name: string }): Promise<void>;
  findWorkspace(workspaceId: string, userId: string): Promise<Workspace | null>;
  firstWorkspaceFor(userId: string): Promise<Workspace | null>;
  /** Every workspace the user belongs to, oldest first. */
  listWorkspacesFor(userId: string): Promise<Workspace[]>;
  saveSession(s: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Points a session at another workspace (switching, or after leaving one). */
  moveSession(tokenHash: string, workspaceId: string): Promise<void>;
  saveAuthToken(t: AuthTokenRecord): Promise<void>;
  /**
   * Deletes the token and returns its user when it exists, has this purpose and has not expired at `now`.
   * Atomic, so two requests racing with one link cannot both succeed.
   */
  consumeAuthToken(tokenHash: string, purpose: AuthTokenPurpose, now: Date): Promise<{ userId: string } | null>;
  deleteAuthTokens(userId: string, purpose: AuthTokenPurpose): Promise<void>;
  /** Replaces the password hash and deletes every session of the user, together. */
  setPasswordAndRevokeSessions(userId: string, passwordHash: string): Promise<void>;
  /** Owners and admins of a workspace: who gets account emails such as usage alerts. */
  listWorkspaceAdmins(workspaceId: string): Promise<User[]>;
  /** Sets email_verified_at unless it is already set. */
  markEmailVerified(userId: string, at: Date): Promise<void>;
  /** How many people belong to the workspace. */
  memberCount(workspaceId: string): Promise<number>;
  /** Sets the display name; null clears it. */
  setName(userId: string, name: string | null): Promise<void>;
  /**
   * Deletes the user, and with them every workspace where they are the only member (its sites go
   * too). Refuses, deleting nothing, while they own a workspace that has other members.
   * Returns the ids of the deleted workspaces, or null when refused or the user is gone.
   */
  deleteUser(userId: string): Promise<{ deletedWorkspaceIds: string[] } | null>;
}

/**
 * Delivers the emails that carry auth tokens. The app implements it with @logbeam/mailer; auth never knows
 * about providers or templates. Throw when the email could not be handed to the provider.
 */
export interface AuthNotifier {
  passwordReset(user: User, token: string): Promise<void>;
  emailVerification(user: User, token: string): Promise<void>;
}
