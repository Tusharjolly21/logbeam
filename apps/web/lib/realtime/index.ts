import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { withPublicDemo } from "../demo/public-demo";
import { LABEL_TRAITS } from "../persons/types";
import { personTitle } from "../persons/view";
import { ClickHouseRealtime } from "./clickhouse";
import { CachedVisitorContext, DemoVisitorContext, withVisitorContext, type VisitorContextSource } from "./context";
import { ClickHouseVisitorContext } from "./context-clickhouse";
import { demoLiveEvents } from "./demo";
import { MemoryRealtime } from "./memory";
import type { RealtimeSource } from "./types";

export type { ActivePage, LiveEvent, MinuteBucket, RealtimeSnapshot, RealtimeSource } from "./types";

let source: RealtimeSource | null = null;

/**
 * Read-only ClickHouse client for endpoints the browser polls every few seconds (install check):
 * fail fast rather than pile up requests.
 */
export function fastClickHouseClient(env: NodeJS.ProcessEnv): ClickHouseClient {
  return clickHouseClient(env, { timeoutMs: 5_000, readonly: true });
}

/**
 * Read-only ClickHouse client for the live view. It waits longer than the install check: the live
 * view asks again only after an answer, so a slow answer never piles up, and a database that is
 * waking up or busy for a few seconds should give a late answer rather than "Reconnecting".
 */
export const LIVE_TIMEOUT_MS = 12_000;
function liveClickHouseClient(env: NodeJS.ProcessEnv): ClickHouseClient {
  return clickHouseClient(env, { timeoutMs: LIVE_TIMEOUT_MS, readonly: true });
}

let samplePeople: Promise<{ id: string; name: string }[]> | null = null;

/** The sample People list with display names, for demo visitors who are "signed in". */
function demoPeople(env: NodeJS.ProcessEnv): Promise<{ id: string; name: string }[]> {
  samplePeople ??= (async () => {
    // Loaded on demand: the persons module reaches back to this one through the MCP tools.
    const { personStore } = await import("../persons");
    const store = personStore(env);
    const rows = await store.list("demo", { limit: 24, offset: 0 });
    const traits = await store.traitsOf("demo", rows.map((r) => r.personId), LABEL_TRAITS);
    return rows.map((r) => ({ id: r.personId, name: personTitle(r.personId, traits[r.personId] ?? {}).title }));
  })();
  return samplePeople;
}

let visitorContext: VisitorContextSource | null = null;

/**
 * Who visitors are beyond their events (signed-in person, number of visits), looked up in batches
 * and cached: for the live feed, the Visitors and Sessions lists and a visitor's page.
 */
export function getVisitorContext(env: NodeJS.ProcessEnv = process.env): VisitorContextSource {
  if (visitorContext) return visitorContext;
  if (env.CLICKHOUSE_URL) visitorContext = withPublicDemo<VisitorContextSource>(new CachedVisitorContext(new ClickHouseVisitorContext(liveClickHouseClient(env))), () => new DemoVisitorContext(() => demoPeople(env)), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") visitorContext = new DemoVisitorContext(() => demoPeople(env));
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return visitorContext;
}

/**
 * The signed-in people behind some visitors, by visitor id. Empty when the lookup fails: the
 * lists still show every visitor, under their visitor name.
 */
export async function peopleOfVisitors(siteId: string, visitorIds: readonly string[], now = new Date()): Promise<Record<string, { id: string; name: string }>> {
  const out: Record<string, { id: string; name: string }> = {};
  if (visitorIds.length === 0) return out;
  try {
    for (const [id, c] of await getVisitorContext().lookup(siteId, [...new Set(visitorIds)], now)) if (c.person) out[id] = c.person;
  } catch (e) {
    console.error("visitor people lookup failed", e);
  }
  return out;
}

/** Same store selection as getStatsSource: ClickHouse when CLICKHOUSE_URL is set, live sample data when LOGBEAM_DEMO_DATA=1. */
export function getRealtimeSource(env: NodeJS.ProcessEnv = process.env): RealtimeSource {
  if (source) return source;
  if (env.CLICKHOUSE_URL) {
    // The public demo's live view: sample events, and sample people from the routed visitor context.
    const sample = () => withVisitorContext(new MemoryRealtime(demoLiveEvents), getVisitorContext(env));
    source = withPublicDemo<RealtimeSource>(withVisitorContext(new ClickHouseRealtime(liveClickHouseClient(env)), getVisitorContext(env)), sample, env);
  } else if (env.LOGBEAM_DEMO_DATA === "1") {
    source = withVisitorContext(new MemoryRealtime(demoLiveEvents), getVisitorContext(env));
  } else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}
