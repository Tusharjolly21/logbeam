/**
 * What a token may do. analytics:write adds goals, funnels and chart notes; notes:write only adds
 * chart notes (for deploy pipelines). No scope can delete anything.
 */
export type Scope = "analytics:read" | "analytics:write" | "notes:write";
export const SCOPES: readonly Scope[] = ["analytics:read", "analytics:write", "notes:write"];

/** Scopes that change data. They only work while the token's creator may still change the workspace's sites. */
export const WRITE_SCOPES: readonly Scope[] = ["analytics:write", "notes:write"];

/** The combinations of scopes a token can be created with, as offered in the dashboard. */
export type AccessLevel = "read" | "write" | "notes";
export const ACCESS_LEVELS: Readonly<Record<AccessLevel, readonly Scope[]>> = {
  read: ["analytics:read"],
  write: ["analytics:read", "analytics:write"],
  notes: ["notes:write"],
};

export function isAccessLevel(value: unknown): value is AccessLevel {
  return typeof value === "string" && Object.hasOwn(ACCESS_LEVELS, value);
}

/** The level a set of scopes was created with, or null for a combination no level grants. */
export function accessLevelOf(scopes: readonly Scope[]): AccessLevel | null {
  const have = [...new Set(scopes)].sort().join(" ");
  for (const [level, granted] of Object.entries(ACCESS_LEVELS) as [AccessLevel, readonly Scope[]][]) {
    if ([...granted].sort().join(" ") === have) return level;
  }
  return null;
}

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
  /** The token's scopes, less the write scopes when its creator can no longer make changes. May be empty. */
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

/** What a member may do in a workspace right now: "edit" changes site settings, "view" only reads. */
export type MemberAccess = "edit" | "view";

/** Answers for the service that live in other packages (auth memberships, sites). */
export interface WorkspaceDirectory {
  /** Ids of the sites that belong to the workspace right now. */
  siteIds(workspaceId: string): Promise<string[]>;
  /** The user's access in the workspace, or null when they are no longer a member. */
  memberAccess(workspaceId: string, userId: string): Promise<MemberAccess | null>;
}
