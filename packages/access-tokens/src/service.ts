import { randomUUID } from "node:crypto";
import { displayPrefix, generateSecret, hashSecret, looksLikeSecret } from "./secret";
import { ACCESS_LEVELS, isAccessLevel, WRITE_SCOPES, type AccessLevel, type AccessToken, type AccessTokenStore, type TokenPrincipal, type WorkspaceDirectory } from "./types";

export const MAX_NAME_LENGTH = 80;
export const MAX_TOKENS_PER_WORKSPACE = 50;
export const MAX_EXPIRY_DAYS = 365;
const DAY_MS = 86_400_000;

export type CreateError = "invalid_name" | "no_sites" | "unknown_site" | "invalid_expiry" | "invalid_scope" | "too_many_tokens";
export type CreateResult =
  | { ok: true; token: AccessToken; /** Shown once. Only its hash is stored. */ secret: string }
  | { ok: false; error: CreateError };

export interface CreateTokenInput {
  workspaceId: string;
  userId: string;
  name: string;
  siteIds: string[];
  /** What the token may do. Default "read". */
  access?: AccessLevel;
  /** Days until the token stops working, or null for no expiry. */
  expiresInDays: number | null;
}

export interface AccessTokenServiceOptions {
  store: AccessTokenStore;
  directory: WorkspaceDirectory;
  now?: () => Date;
}

export type AccessTokenService = ReturnType<typeof createAccessTokenService>;

/**
 * Creates, lists, revokes and verifies workspace access tokens. Permission to manage tokens
 * (which roles may) is decided by the caller; this service enforces the token's own rules.
 */
export function createAccessTokenService(opts: AccessTokenServiceOptions) {
  const { store, directory } = opts;
  const now = opts.now ?? (() => new Date());

  return {
    async create(input: CreateTokenInput): Promise<CreateResult> {
      const name = input.name.trim();
      if (!name || name.length > MAX_NAME_LENGTH) return { ok: false, error: "invalid_name" };
      const access = input.access ?? "read";
      if (!isAccessLevel(access)) return { ok: false, error: "invalid_scope" };
      const scopes = [...ACCESS_LEVELS[access]];
      const days = input.expiresInDays;
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > MAX_EXPIRY_DAYS)) return { ok: false, error: "invalid_expiry" };

      const siteIds = [...new Set(input.siteIds)];
      if (siteIds.length === 0) return { ok: false, error: "no_sites" };
      const owned = new Set(await directory.siteIds(input.workspaceId));
      if (siteIds.some((id) => !owned.has(id))) return { ok: false, error: "unknown_site" };

      const existing = await store.listForWorkspace(input.workspaceId);
      if (existing.filter((t) => isActive(t, now())).length >= MAX_TOKENS_PER_WORKSPACE) return { ok: false, error: "too_many_tokens" };

      const secret = generateSecret();
      const createdAt = now();
      const token: AccessToken = {
        id: randomUUID(),
        workspaceId: input.workspaceId,
        createdBy: input.userId,
        name,
        siteIds,
        scopes,
        displayPrefix: displayPrefix(secret),
        createdAt,
        expiresAt: days === null ? null : new Date(createdAt.getTime() + days * DAY_MS),
        lastUsedAt: null,
        revokedAt: null,
      };
      await store.insert({ ...token, secretHash: hashSecret(secret) });
      return { ok: true, token, secret };
    },

    list(workspaceId: string): Promise<AccessToken[]> {
      return store.listForWorkspace(workspaceId);
    },

    /** Revoking is immediate: the next request with the token fails. Returns false for unknown or already revoked tokens. */
    revoke(workspaceId: string, tokenId: string): Promise<boolean> {
      return store.revoke(workspaceId, tokenId, now());
    },

    /**
     * Resolves a presented secret to what it may do, or null when it is malformed, unknown,
     * revoked, expired, or its creator has left the workspace. Sites deleted since the token was
     * created are dropped from the result, and so are write scopes while the creator is a viewer:
     * a token never does more than the person who made it could do now.
     */
    async verify(secret: string | null | undefined): Promise<TokenPrincipal | null> {
      if (!secret || !looksLikeSecret(secret)) return null;
      const t = await store.findBySecretHash(hashSecret(secret));
      const at = now();
      if (!t || !isActive(t, at)) return null;
      const [access, current] = await Promise.all([directory.memberAccess(t.workspaceId, t.createdBy), directory.siteIds(t.workspaceId)]);
      if (!access) return null;
      const live = new Set(current);
      const scopes = access === "edit" ? [...t.scopes] : t.scopes.filter((s) => !WRITE_SCOPES.includes(s));
      await store.touch(t.id, at);
      return { tokenId: t.id, workspaceId: t.workspaceId, userId: t.createdBy, siteIds: t.siteIds.filter((id) => live.has(id)), scopes };
    },
  };
}

export function isActive(t: Pick<AccessToken, "revokedAt" | "expiresAt">, at: Date): boolean {
  return t.revokedAt === null && (t.expiresAt === null || t.expiresAt.getTime() > at.getTime());
}
