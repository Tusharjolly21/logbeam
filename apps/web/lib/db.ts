import { Pool } from "pg";

// One Postgres pool per database URL per server process, shared by auth and billing and kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamPools?: Map<string, Pool> };

export function sharedPool(url: string): Pool {
  g.__logbeamPools ??= new Map();
  let pool = g.__logbeamPools.get(url);
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 5 });
    g.__logbeamPools.set(url, pool);
  }
  return pool;
}
