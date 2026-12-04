import type { BillingStore, UsageSource } from "./ports";
import type { Subscription } from "./subscription";

const copy = (s: Subscription): Subscription => ({ ...s });

/** In-memory BillingStore for tests and local demos. */
export function createMemoryBillingStore(): BillingStore {
  const subs = new Map<string, Subscription>();
  const events = new Set<string>();
  return {
    async getSubscription(workspaceId) {
      const s = subs.get(workspaceId);
      return s ? copy(s) : null;
    },
    async findByProviderSubscriptionId(provider, id) {
      const s = [...subs.values()].find((x) => x.provider === provider && x.providerSubscriptionId === id);
      return s ? copy(s) : null;
    },
    async insertIfAbsent(sub) {
      if (subs.has(sub.workspaceId)) return false;
      subs.set(sub.workspaceId, copy(sub));
      return true;
    },
    async saveIfNewer(sub) {
      const cur = subs.get(sub.workspaceId);
      if (cur && cur.lastEventAt > sub.lastEventAt) return false;
      subs.set(sub.workspaceId, copy(sub));
      return true;
    },
    async markEventProcessed(provider, eventId) {
      const key = `${provider}:${eventId}`;
      if (events.has(key)) return false;
      events.add(key);
      return true;
    },
  };
}

/** UsageSource backed by a map, for tests. */
export function createFixedUsage(counts: Record<string, number> = {}): UsageSource & { set(workspaceId: string, n: number): void } {
  return {
    async countEvents(workspaceId) { return counts[workspaceId] ?? 0; },
    set(workspaceId, n) { counts[workspaceId] = n; },
  };
}
