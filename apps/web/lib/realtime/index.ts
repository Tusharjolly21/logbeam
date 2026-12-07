import { createClient, type ClickHouseClient } from "@clickhouse/client";
import { ClickHouseRealtime } from "./clickhouse";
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
  return createClient({
    url: env.CLICKHOUSE_URL,
    username: env.CLICKHOUSE_USER ?? "default",
    password: env.CLICKHOUSE_PASSWORD ?? "",
    database: env.CLICKHOUSE_DATABASE ?? "logbeam",
    request_timeout: 5_000,
    clickhouse_settings: { readonly: "1", max_execution_time: 5 },
  });
}

/** Same store selection as getStatsSource: ClickHouse when CLICKHOUSE_URL is set, live sample data when LOGBEAM_DEMO_DATA=1. */
export function getRealtimeSource(env: NodeJS.ProcessEnv = process.env): RealtimeSource {
  if (source) return source;
  if (env.CLICKHOUSE_URL) {
    source = new ClickHouseRealtime(fastClickHouseClient(env));
  } else if (env.LOGBEAM_DEMO_DATA === "1") source = new MemoryRealtime(demoLiveEvents);
  else throw new Error("No analytics store configured: set CLICKHOUSE_URL, or LOGBEAM_DEMO_DATA=1 for sample data");
  return source;
}
