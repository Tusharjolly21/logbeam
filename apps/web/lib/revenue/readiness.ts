import type { RevenueProvider } from "@logbeam/sites";

/* Whether a site with no sales yet is still to be set up, or set up and waiting for its first sale. Pure. */

export interface ProviderConnection {
  provider: RevenueProvider;
  /** False until the signing secret is saved: deliveries are refused until then. */
  hasSecret: boolean;
  createdAt: Date;
}

export type RevenueEmptyState =
  | { kind: "setup" }
  | {
      kind: "waiting";
      /** Providers that can deliver payments now, oldest first. */
      listening: { provider: RevenueProvider; since: Date }[];
      /** Providers added but still missing their signing secret. */
      unfinished: RevenueProvider[];
      /** When the server key was made, if there is one. */
      keySince: Date | null;
    };

/**
 * With no sales yet: "waiting" once anything can deliver a sale (a provider with its secret, or a server key),
 * otherwise "setup", where the page shows the setup steps.
 */
export function revenueEmptyState(connections: readonly ProviderConnection[], key: { createdAt: Date } | null): RevenueEmptyState {
  const listening = connections
    .filter((c) => c.hasSecret)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map((c) => ({ provider: c.provider, since: c.createdAt }));
  if (listening.length === 0 && !key) return { kind: "setup" };
  return { kind: "waiting", listening, unfinished: connections.filter((c) => !c.hasSecret).map((c) => c.provider), keySince: key?.createdAt ?? null };
}

/** "a", "a and b", "a, b and c". */
export function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
