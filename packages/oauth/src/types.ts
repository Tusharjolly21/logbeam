import type { Scope } from "@logbeam/access-tokens";

/** Scopes an OAuth app can be granted. Pipelines that only add notes use access tokens instead. */
export type OAuthScope = Extract<Scope, "analytics:read" | "analytics:write">;
export const OAUTH_SCOPES: readonly OAuthScope[] = ["analytics:read", "analytics:write"];

/** The two choices on the consent page. */
export type OAuthAccess = "read" | "write";
export const OAUTH_ACCESS: Readonly<Record<OAuthAccess, readonly OAuthScope[]>> = {
  read: ["analytics:read"],
  write: ["analytics:read", "analytics:write"],
};

/** An app registered with Dynamic Client Registration (RFC 7591). Always a public client. */
export interface OAuthClient {
  id: string;
  name: string;
  redirectUris: string[];
  createdAt: Date;
}

/** One approval: what an app may do, for which sites, on whose behalf. */
export interface OAuthGrant {
  id: string;
  clientId: string;
  workspaceId: string;
  userId: string;
  siteIds: string[];
  scopes: OAuthScope[];
  /** The MCP server URL its tokens are for. */
  resource: string;
  createdAt: Date;
  lastUsedAt: Date | null;
  revokedAt: Date | null;
}

/** A grant as listed under Settings, with the app's name and the addresses it registered. */
export interface Connection extends OAuthGrant {
  clientName: string;
  clientRedirectUris: string[];
}

export type TokenKind = "code" | "access" | "refresh";

export interface StoredToken {
  /** SHA-256 of the secret, hex. */
  hash: string;
  kind: TokenKind;
  grantId: string;
  expiresAt: Date;
  usedAt: Date | null;
  /** Codes only. */
  redirectUri: string | null;
  /** Codes only: base64url SHA-256 of the PKCE verifier. */
  codeChallenge: string | null;
}

/** Persistence port. Postgres (db/postgres/025_oauth.sql) in production, memory in tests and demo mode. */
export interface OAuthStore {
  insertClient(client: OAuthClient): Promise<void>;
  findClient(id: string): Promise<OAuthClient | null>;
  insertGrant(grant: OAuthGrant): Promise<void>;
  findGrant(id: string): Promise<OAuthGrant | null>;
  /**
   * The workspace's connected apps, newest first: grants that are not revoked and whose code the app
   * redeemed for tokens. An approval whose code was never redeemed is not a connection, so it neither
   * shows under Settings nor counts toward the limit.
   */
  listConnections(workspaceId: string): Promise<Connection[]>;
  /** Revokes the grant if it is the workspace's and still active. Returns whether it changed. */
  revokeGrant(workspaceId: string, grantId: string, at: Date): Promise<boolean>;
  /** Revokes a grant whatever its workspace (a reused code or refresh token). */
  revokeGrantById(grantId: string, at: Date): Promise<void>;
  /** Records use. Implementations may skip the write when the last recorded use is recent. */
  touchGrant(grantId: string, at: Date): Promise<void>;
  insertToken(token: StoredToken): Promise<void>;
  findToken(hash: string): Promise<StoredToken | null>;
  /**
   * Marks a code or refresh token used. Atomic: of two concurrent calls for the same token only one
   * gets true, so a code is redeemed once even under a race.
   */
  markUsed(hash: string, at: Date): Promise<boolean>;
  /**
   * Housekeeping: deletes tokens that expired before `before`, and registered apps that never got a
   * grant and were registered before `before`. Returns how many rows went.
   */
  purge(before: Date): Promise<number>;
}
