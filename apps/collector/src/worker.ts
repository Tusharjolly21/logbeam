import { AsyncLocalStorage } from "node:async_hooks";
import type { KvNamespace, Pool as SitePool } from "@logbeam/sites";
import { Pool } from "pg";
import { handleCollect, type CollectorDeps } from "./collect";
import { queueEnqueue, type QueueProducer } from "./queue";
import { buildDeps, readConfig } from "./runtime";

/** Hyperdrive, Cloudflare's connection pooler in front of Postgres (wrangler.jsonc). */
interface Hyperdrive {
  connectionString: string;
}

/** Cloudflare's rate limiting binding (wrangler.jsonc `ratelimits`). Counts are per Cloudflare location. */
export interface RateLimitBinding {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

/** Worker settings: plain-text vars and secrets (the same names as the Node server), plus bindings. */
export type WorkerEnv = Record<string, unknown> & { HYPERDRIVE?: Hyperdrive; EVENTS_LIMITER?: RateLimitBinding; EVENTS_QUEUE?: QueueProducer; SITE_SETTINGS?: KvNamespace };

/**
 * Caps events per site and visitor address with the EVENTS_LIMITER binding. The address is only a
 * counter key inside Cloudflare and is never stored. If the limiter itself fails, the request is
 * let through: losing real visits is worse than a few extra rows.
 */
export function rateLimit(binding: RateLimitBinding | undefined): CollectorDeps["allowRequest"] {
  if (!binding) return undefined;
  return async (siteId, ip) => {
    try {
      return (await binding.limit({ key: `${siteId}|${ip}` })).success;
    } catch (err) {
      console.error("collector rate limiter failed", err);
      return true;
    }
  };
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

/** The pool of the request running now. A Worker may not use a connection another request opened. */
const requestPool = new AsyncLocalStorage<Pool>();

/** What the stores hold: no connection of its own, so the caches in `deps` can outlive any request. */
const db: SitePool = {
  query: (text, params) => current().query(text, params),
  connect: () => current().connect(),
};

function current(): Pool {
  const pool = requestPool.getStore();
  if (!pool) throw new Error("collector: database used outside a request");
  return pool;
}

const strings = (env: WorkerEnv): Record<string, string | undefined> =>
  Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => typeof e[1] === "string"));

/**
 * Builds the Worker. Settings are read once per isolate, so a misconfiguration fails the first
 * request loudly (500 and a log line) instead of storing events wrongly. Site and key lookups stay
 * cached across requests; only the database connection is per request.
 */
export function createWorker(makePool: (connectionString: string) => Pool = (cs) => new Pool({ connectionString: cs, max: 2 })) {
  let deps: CollectorDeps | null = null;
  let databaseUrl = "";
  return {
    async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContextLike): Promise<Response> {
      if (new URL(request.url).pathname === "/healthz") return new Response("ok", { headers: { "content-type": "text/plain" } });
      try {
        if (!deps) {
          // With Hyperdrive and the queue bound, the Worker needs no Postgres address or ClickHouse login of its own.
          const cfg = readConfig(strings(env), { database: Boolean(env.HYPERDRIVE), eventsQueue: Boolean(env.EVENTS_QUEUE) });
          databaseUrl = cfg.databaseUrl;
          deps = { ...buildDeps(cfg, db, console.error, env.SITE_SETTINGS), allowRequest: rateLimit(env.EVENTS_LIMITER) };
          // With the queue bound, a 202 means the rows are on the queue; apps/ingestd-worker writes them to ClickHouse.
          if (env.EVENTS_QUEUE) deps.enqueue = queueEnqueue(env.EVENTS_QUEUE);
        }
        const pool = makePool(env.HYPERDRIVE?.connectionString ?? databaseUrl);
        try {
          return await requestPool.run(pool, () => handleCollect(request, deps!));
        } finally {
          ctx.waitUntil(pool.end());
        }
      } catch (err) {
        console.error("collector error", err);
        return new Response('{"error":"internal"}', { status: 500, headers: { "content-type": "application/json" } });
      }
    },
  };
}

export default createWorker();
