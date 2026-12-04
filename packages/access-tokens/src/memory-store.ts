import type { AccessToken, AccessTokenStore, StoredToken } from "./types";

const publicView = ({ secretHash: _hash, ...t }: StoredToken): AccessToken => ({ ...t, siteIds: [...t.siteIds], scopes: [...t.scopes] });

export function createMemoryTokenStore(): AccessTokenStore {
  const tokens = new Map<string, StoredToken>();
  return {
    async insert(token) { tokens.set(token.id, { ...token }); },
    async findBySecretHash(hash) {
      const t = [...tokens.values()].find((x) => x.secretHash === hash);
      return t ? { ...t } : null;
    },
    async listForWorkspace(workspaceId) {
      return [...tokens.values()]
        .filter((t) => t.workspaceId === workspaceId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(publicView);
    },
    async revoke(workspaceId, tokenId, at) {
      const t = tokens.get(tokenId);
      if (!t || t.workspaceId !== workspaceId || t.revokedAt) return false;
      t.revokedAt = at;
      return true;
    },
    async touch(tokenId, at) {
      const t = tokens.get(tokenId);
      if (t) t.lastUsedAt = at;
    },
  };
}
