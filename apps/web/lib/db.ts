import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Pool, type PoolClient, type QueryResult } from "pg";

/**
 * What the Postgres stores use: one query, or a client for a transaction. Matches the slice of
 * pg.Pool that every package's store accepts.
 */
export interface Db {
  query(text: string, params?: unknown[]): Promise<QueryResult>;
  connect(): Promise<PoolClient>;
}

/** Hyperdrive, Cloudflare's connection pooler in front of Postgres, as bound in wrangler.jsonc. */
interface HyperdriveBinding {
  connectionString: string;
}

const g = globalThis as unknown as { __logbeamPools?: Map<string, Pool> };
/** One pool per request on Cloudflare, dropped with the request's context. */
const requestPools = new WeakMap<object, Pool>();

function cloudflareRequest(): { ctx: object; hyperdrive: HyperdriveBinding | undefined } | null {
  try {
    const { ctx, env } = getCloudflareContext();
    return { ctx, hyperdrive: (env as { HYPERDRIVE?: HyperdriveBinding }).HYPERDRIVE };
  } catch {
    // Not on Cloudflare (Node: next start, tests, self-hosting).
    return null;
  }
}

/**
 * The pool for the code running now. On Node that is one pool per DATABASE_URL, shared by the
 * whole process. On Cloudflare Workers a connection cannot outlive the request that opened it, so
 * each request gets its own small pool, through Hyperdrive when it is bound (Hyperdrive keeps the
 * real connections to Postgres warm, so opening one per request is cheap).
 */
export function currentPool(url: string): Pool {
  const cf = cloudflareRequest();
  if (cf) {
    let pool = requestPools.get(cf.ctx);
    if (!pool) {
      pool = new Pool({ connectionString: cf.hyperdrive?.connectionString ?? url, max: 5 });
      requestPools.set(cf.ctx, pool);
    }
    return pool;
  }
  g.__logbeamPools ??= new Map();
  let pool = g.__logbeamPools.get(url);
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 10 });
    g.__logbeamPools.set(url, pool);
  }
  return pool;
}

/**
 * The database for DATABASE_URL. Services keep this object for the life of the process, so it
 * holds no connection itself: each call goes to the pool of the request it runs in.
 */
export function poolFor(url: string): Db {
  return {
    query: (text, params) => currentPool(url).query(text, params),
    connect: () => currentPool(url).connect(),
  };
}
