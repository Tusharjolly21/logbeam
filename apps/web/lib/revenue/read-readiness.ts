import "server-only";
import { getCurrentWorkspace } from "../auth";
import { revenueKeys } from "../revenue-keys";
import { revenueWebhooks } from "../revenue-webhooks";
import { revenueEmptyState, type RevenueEmptyState } from "./readiness";

/** With no sales to show: is anything connected that could send one? Read only then, so a page with sales skips it. */
export async function readRevenueEmptyState(siteId: string): Promise<RevenueEmptyState> {
  const workspace = await getCurrentWorkspace();
  const [connections, key] = await Promise.all([revenueWebhooks()?.list(workspace.id, siteId) ?? null, revenueKeys().status(workspace.id, siteId)]);
  return revenueEmptyState(connections?.ok ? connections.value : [], key.ok ? key.value : null);
}
