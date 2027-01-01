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

/** The slice of the container API that replacing an old container needs (ctx.container). */
export interface ReplaceableContainer {
  readonly running: boolean;
  /** The deployed version's images, not the one the running container uses. */
  readonly images: { base: string };
  /** What is running: null for nothing, an empty image while it starts. */
  inspect(): Promise<{ image: string } | null>;
  signal(signal: number): void;
  /** Settles when the container exits. */
  monitor(): Promise<void>;
  destroy(): Promise<void>;
}

const SIGTERM = 15;

/**
 * Stops a container that still runs an earlier deploy's image, so the caller starts the new one. Cloudflare
 * never does this for `scheduling_policy: "durable_object"`: a running container keeps its first image, and one
 * with steady traffic never sleeps, so without this a deploy would not reach it. crawlerd finishes the requests it
 * holds on SIGTERM; after `drainMs` it is stopped anyway.
 *
 * Returns whether the answer is final for this deploy. It is not while the container is still starting, or when
 * Cloudflare cannot say what runs: that must never stop traffic, so the container is used as it is and the next
 * request asks again.
 */
export async function stopOutdated(c: ReplaceableContainer, opts: { drainMs: number; sleep?: (ms: number) => Promise<void> }): Promise<boolean> {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  if (!c.running) return true;
  let image: string | undefined;
  try {
    image = (await c.inspect())?.image;
  } catch (err) {
    console.error("crawlerd: could not inspect the running container", err);
    return false;
  }
  if (image === undefined) return true;
  if (image === "") return false;
  if (image === c.images.base) return true;
  console.log("crawlerd: replacing a container from an earlier deploy");
  c.signal(SIGTERM);
  await Promise.race([c.monitor().catch(() => undefined), sleep(opts.drainMs)]);
  if (c.running) await c.destroy();
  return true;
}

/** The request as the container should see it: same path, query, method, headers and body, plain http. */
export function forContainer(request: Request): Request {
  const url = new URL(request.url);
  url.protocol = "http:";
  url.host = "container";
  url.port = "";
  return new Request(url, request);
}
