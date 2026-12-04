/** What a token may do. Only read access to analytics exists today; the field keeps room for more. */
export type Scope = "analytics:read";
export const SCOPES: readonly Scope[] = ["analytics:read"];

/** A token as shown in the dashboard. The secret itself is never stored or returned after creation. */
export interface AccessToken {
  id: string;
  workspaceId: string;
  /** User who created it. The token stops working when they leave the workspace. */
  createdBy: string;
  name: string;
  /** Sites the token can read. Never empty: a token sees nothing it was not given explicitly. */
  siteIds: string[];
  scopes: Scope[];
  /** First characters of the secret, so people can tell tokens apart ("lb_at_Xk3f…"). */
  displayPrefix: string;
  createdAt: Date;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}

export interface StoredToken extends AccessToken {
  /** SHA-256 of the full secret, hex. */
  secretHash: string;
}

/** Who a verified token acts for. */
export interface TokenPrincipal {
  tokenId: string;
  workspaceId: string;
  userId: string;
  siteIds: string[];
  scopes: Scope[];
}

/** Persistence port. Postgres in production, memory in tests and demo mode. */
export interface AccessTokenStore {
  insert(token: StoredToken): Promise<void>;
  findBySecretHash(secretHash: string): Promise<StoredToken | null>;
  /** Tokens of a workspace, newest first, including revoked ones. */
  listForWorkspace(workspaceId: string): Promise<AccessToken[]>;
  /** Sets revoked_at if the token belongs to the workspace and is not revoked yet. Returns whether it changed. */
  revoke(workspaceId: string, tokenId: string, at: Date): Promise<boolean>;
  /** Records use. Implementations may skip the write when the last recorded use is recent. */
  touch(tokenId: string, at: Date): Promise<void>;
}

/** Answers for the service that live in other packages (auth memberships, sites). */
export interface WorkspaceDirectory {
  /** Ids of the sites that belong to the workspace right now. */
  siteIds(workspaceId: string): Promise<string[]>;
  /** Whether the user is still a member of the workspace. */
  isMember(workspaceId: string, userId: string): Promise<boolean>;
}
