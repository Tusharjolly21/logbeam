import { AsyncLocalStorage } from "node:async_hooks";
import type { Pool as SitePool } from "@logbeam/sites";
import { Pool } from "pg";
import { handleCollect, type CollectorDeps } from "./collect";
import { buildDeps, readConfig } from "./runtime";

/** Hyperdrive, Cloudflare's connection pooler in front of Postgres (wrangler.jsonc). */
interface Hyperdrive {
  connectionString: string;
}

/** Worker settings: plain-text vars and secrets (the same names as the Node server), plus bindings. */
export type WorkerEnv = Record<string, unknown> & { HYPERDRIVE?: Hyperdrive };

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
          const cfg = readConfig(strings(env));
          databaseUrl = cfg.databaseUrl;
          deps = buildDeps(cfg, db);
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
