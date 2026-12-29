import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  createKvSharedSettings,
  createPostgresExclusionStore,
  createPostgresSiteStore,
  createSettingsPublisher,
  type KvNamespace,
  type SettingsPublisher,
} from "@logbeam/sites";
import { poolFor } from "./db";

/** The SITE_SETTINGS namespace of the request running now (wrangler.jsonc); null outside Cloudflare. */
function siteSettingsKv(): KvNamespace | null {
  try {
    return (getCloudflareContext().env as { SITE_SETTINGS?: KvNamespace }).SITE_SETTINGS ?? null;
  } catch {
    return null; // Node: next start, tests, self-hosting. The collector reads Postgres there.
  }
}

/**
 * Keeps the collector's copy of site settings up to date (packages/sites/src/shared-settings.ts). Reads through plain
 * stores, not the publishing ones the app uses. Null where there is no copy to keep.
 */
export function settingsPublisher(databaseUrl: string): SettingsPublisher | null {
  const kv = siteSettingsKv();
  if (!kv) return null;
  const db = poolFor(databaseUrl);
  return createSettingsPublisher({
    sites: createPostgresSiteStore(db),
    exclusions: createPostgresExclusionStore(db),
    shared: createKvSharedSettings(kv),
    onError: (e) => console.error("site settings copy failed", e),
  });
}
