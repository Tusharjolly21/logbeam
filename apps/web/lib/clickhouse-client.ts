import { createClient, type ClickHouseClient } from "@clickhouse/client-web";

export type { ClickHouseClient };

type Env = Record<string, string | undefined>;

export interface ClickHouseClientOptions {
  /** How long a request may take, in ms. The server is told to stop at the same time. */
  timeoutMs: number;
  /** Refuse writes at the server. True for every reader; only the retention purger writes. */
  readonly: boolean;
}

/**
 * The web app's ClickHouse client. It speaks HTTP through `fetch` (the web flavour of the official
 * client), so the same code runs on Node and on Cloudflare Workers, where a Node HTTP agent cannot
 * live across requests. Holds no sockets of its own, so one client per process or isolate is safe.
 */
export function clickHouseClient(env: Env, { timeoutMs, readonly }: ClickHouseClientOptions): ClickHouseClient {
  return createClient({
    url: env.CLICKHOUSE_URL,
    username: env.CLICKHOUSE_USER ?? "default",
    password: env.CLICKHOUSE_PASSWORD ?? "",
    database: env.CLICKHOUSE_DATABASE ?? "logbeam",
    request_timeout: timeoutMs,
    clickhouse_settings: readonly ? { readonly: "1", max_execution_time: Math.ceil(timeoutMs / 1000) } : {},
  });
}
