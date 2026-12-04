import type { BillingStatus } from "./service";

export interface QuotaGateDeps {
  /** Resolves the workspace that owns a site. Null for unknown sites. */
  workspaceOfSite(siteId: string): Promise<string | null>;
  /** Usually billing.getStatus. */
  status(workspaceId: string): Promise<Pick<BillingStatus, "usage">>;
  /** How long a decision is reused. Usage is counted from ClickHouse, so a minute of lag is fine against a 20% soft margin. */
  ttlMs?: number;
  now?: () => number;
  onError?: (err: unknown, siteId: string) => void;
}

/**
 * Decides whether the collector may accept events for a site, caching per workspace.
 * Fails open: if billing or usage lookups error, events are accepted. Losing a customer's data
 * because our own billing path is down is worse than briefly over-collecting.
 */
export function createQuotaGate(deps: QuotaGateDeps) {
  const ttl = deps.ttlMs ?? 60_000;
  const now = deps.now ?? Date.now;
  const cache = new Map<string, { allowed: boolean; until: number }>();
  const siteOwner = new Map<string, { workspaceId: string | null; until: number }>();

  async function workspaceFor(siteId: string): Promise<string | null> {
    const hit = siteOwner.get(siteId);
    if (hit && hit.until > now()) return hit.workspaceId;
    const workspaceId = await deps.workspaceOfSite(siteId);
    siteOwner.set(siteId, { workspaceId, until: now() + ttl });
    return workspaceId;
  }

  return {
    /** Matches CollectorDeps.allowCollection. */
    async allows(siteId: string): Promise<boolean> {
      try {
        const ws = await workspaceFor(siteId);
        if (!ws) return true; // Unknown ownership is the collector's problem (it 401s unknown keys), not billing's.
        const hit = cache.get(ws);
        if (hit && hit.until > now()) return hit.allowed;
        const { usage } = await deps.status(ws);
        const allowed = usage.level !== "blocked";
        cache.set(ws, { allowed, until: now() + ttl });
        return allowed;
      } catch (err) {
        deps.onError?.(err, siteId);
        return true;
      }
    },
    /** Drop a cached decision, e.g. right after a webhook upgrades the plan. */
    invalidate(workspaceId: string): void {
      cache.delete(workspaceId);
    },
  };
}
