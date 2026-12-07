/** The container's port: crawlerd's default PORT. */
export const PORT = 8788;

/** Worker secrets handed to the container as environment variables. Empty ones are left out. */
export const CONTAINER_SETTINGS = ["DATABASE_URL", "CLICKHOUSE_URL", "CLICKHOUSE_USER", "CLICKHOUSE_PASSWORD", "CLICKHOUSE_DATABASE", "LOGBEAM_KEY_CACHE_MS"] as const;
const REQUIRED = ["DATABASE_URL", "CLICKHOUSE_URL"] as const;

export function containerEnv(env: Record<string, unknown>): Record<string, string> {
  const missing = REQUIRED.filter((k) => typeof env[k] !== "string" || env[k] === "");
  if (missing.length) throw new Error(`crawlerd: missing Worker secret ${missing.join(", ")}`);
  const out: Record<string, string> = { PORT: String(PORT) };
  for (const k of CONTAINER_SETTINGS) {
    const v = env[k];
    if (typeof v === "string" && v !== "") out[k] = v;
  }
  return out;
}

/** How many containers share the traffic. Each request goes to one picked at random. */
export const INSTANCES = 2;

export function instanceName(random: () => number = Math.random): string {
  return `crawlerd-${Math.floor(random() * INSTANCES)}`;
}

/** Retries `probe` until it answers true or the time runs out. */
export async function waitUntilReady(probe: () => Promise<boolean>, opts: { timeoutMs: number; intervalMs: number; sleep?: (ms: number) => Promise<void>; now?: () => number }): Promise<void> {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const deadline = now() + opts.timeoutMs;
  for (;;) {
    if (await probe().catch(() => false)) return;
    if (now() >= deadline) throw new Error("crawlerd: container did not become ready in time");
    await sleep(opts.intervalMs);
  }
}

/** The request as the container should see it: same path, query, method, headers and body, plain http. */
export function forContainer(request: Request): Request {
  const url = new URL(request.url);
  url.protocol = "http:";
  url.host = "container";
  url.port = "";
  return new Request(url, request);
}
