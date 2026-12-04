import { Pool } from "pg";

const g = globalThis as unknown as { __logbeamPools?: Map<string, Pool> };

/** One Postgres pool per DATABASE_URL per process, shared by accounts and sites. */
export function poolFor(url: string): Pool {
  g.__logbeamPools ??= new Map();
  let pool = g.__logbeamPools.get(url);
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 10 });
    g.__logbeamPools.set(url, pool);
  }
  return pool;
}
