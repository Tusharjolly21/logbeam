import type { Connection, OAuthClient, OAuthGrant, OAuthStore, StoredToken } from "./types";

/** Process-local store for tests and demo mode. */
export class MemoryOAuthStore implements OAuthStore {
  readonly clients = new Map<string, OAuthClient>();
  readonly grants = new Map<string, OAuthGrant>();
  readonly tokens = new Map<string, StoredToken>();

  async insertClient(client: OAuthClient) {
    this.clients.set(client.id, structuredClone(client));
  }
  async findClient(id: string) {
    const c = this.clients.get(id);
    return c ? structuredClone(c) : null;
  }
  async insertGrant(grant: OAuthGrant) {
    this.grants.set(grant.id, structuredClone(grant));
  }
  async findGrant(id: string) {
    const g = this.grants.get(id);
    return g ? structuredClone(g) : null;
  }
  async listConnections(workspaceId: string): Promise<Connection[]> {
    const redeemed = new Set([...this.tokens.values()].filter((t) => t.kind !== "code").map((t) => t.grantId));
    return [...this.grants.values()]
      .filter((g) => g.workspaceId === workspaceId && !g.revokedAt && redeemed.has(g.id))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((g) => {
        const client = this.clients.get(g.clientId);
        return { ...structuredClone(g), clientName: client?.name ?? "", clientRedirectUris: [...(client?.redirectUris ?? [])] };
      });
  }
  async revokeGrant(workspaceId: string, grantId: string, at: Date) {
    const g = this.grants.get(grantId);
    if (!g || g.workspaceId !== workspaceId || g.revokedAt) return false;
    g.revokedAt = at;
    return true;
  }
  async revokeGrantById(grantId: string, at: Date) {
    const g = this.grants.get(grantId);
    if (g && !g.revokedAt) g.revokedAt = at;
  }
  async touchGrant(grantId: string, at: Date) {
    const g = this.grants.get(grantId);
    if (g) g.lastUsedAt = at;
  }
  async insertToken(token: StoredToken) {
    this.tokens.set(token.hash, { ...token });
  }
  async findToken(hash: string) {
    const t = this.tokens.get(hash);
    return t ? { ...t } : null;
  }
  async markUsed(hash: string, at: Date) {
    const t = this.tokens.get(hash);
    if (!t || t.usedAt) return false;
    t.usedAt = at;
    return true;
  }
  async purge(before: Date) {
    let n = 0;
    for (const [h, t] of this.tokens) if (t.expiresAt < before && this.tokens.delete(h)) n++;
    const used = new Set([...this.grants.values()].map((g) => g.clientId));
    for (const [id, c] of this.clients) if (!used.has(id) && c.createdAt < before && this.clients.delete(id)) n++;
    return n;
  }
}
