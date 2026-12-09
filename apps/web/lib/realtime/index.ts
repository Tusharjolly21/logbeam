import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { LABEL_TRAITS } from "../persons/types";
import { personTitle } from "../persons/view";
import { ClickHouseRealtime } from "./clickhouse";
import { CachedVisitorContext, DemoVisitorContext, withVisitorContext } from "./context";
import { ClickHouseVisitorContext } from "./context-clickhouse";
import { demoLiveEvents } from "./demo";
import { MemoryRealtime } from "./memory";
import type { RealtimeSource } from "./types";

export type { ActivePage, LiveEvent, MinuteBucket, RealtimeSnapshot, RealtimeSource } from "./types";

let source: RealtimeSource | null = null;

/**
 * Read-only ClickHouse client for endpoints the browser polls every few seconds (realtime, install check):
 * fail fast rather than pile up requests.
 */
export function fastClickHouseClient(env: NodeJS.ProcessEnv): ClickHouseClient {
  return clickHouseClient(env, { timeoutMs: 5_000, readonly: true });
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

/** Same store selection as getStatsSource: ClickHouse when CLICKHOUSE_URL is set, live sample data when LOGBEAM_DEMO_DATA=1. */
export function getRealtimeSource(env: NodeJS.ProcessEnv = process.env): RealtimeSource {
  if (source) return source;
  if (env.CLICKHOUSE_URL) {
    const client = fastClickHouseClient(env);
    source = withVisitorContext(new ClickHouseRealtime(client), new CachedVisitorContext(new ClickHouseVisitorContext(client)));
  } else if (env.LOGBEAM_DEMO_DATA === "1") {
    source = withVisitorContext(new MemoryRealtime(demoLiveEvents), new DemoVisitorContext(() => demoPeople(env)));
  } else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}
