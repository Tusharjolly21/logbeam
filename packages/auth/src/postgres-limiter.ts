import { createHash } from "node:crypto";
import type { Queryable } from "./postgres-store";
import type { Limiter } from "./service";

/** Rows older than this are deleted as new ones come in, so no limiter window may be longer. */
const KEEP_MS = 24 * 60 * 60 * 1000;

export interface PostgresLimiterOptions {
  /** Keeps limiters that share the table apart, e.g. "signin" and "email". */
  name: string;
  max: number;
  windowMs: number;
  now?: () => Date;
}

/**
 * A Limiter shared by every server process, kept in the auth_rate_limits table
 * (db/postgres/017_auth_rate_limits.sql). Keys are stored as SHA-256 hashes, so the table holds no
 * email or IP address. The check and the count are separate statements: a burst of simultaneous
 * attempts can pass a few over the limit, which is fine for slowing down password guessing.
 */
export function createPostgresLimiter(db: Queryable, opts: PostgresLimiterOptions): Limiter {
  if (opts.windowMs > KEEP_MS) throw new Error("createPostgresLimiter: window longer than a day");
  const now = opts.now ?? (() => new Date());
  const hash = (key: string) => createHash("sha256").update(`${opts.name}|${key}`).digest("hex");
  return {
    async allow(key) {
      const since = new Date(now().getTime() - opts.windowMs);
      const { rows } = await db.query("SELECT count(*)::int AS n FROM auth_rate_limits WHERE key_hash = $1 AND at > $2", [hash(key), since]);
      return (rows[0]?.n ?? 0) < opts.max;
    },
    async fail(key) {
      const t = now();
      await db.query(
        `WITH expired AS (DELETE FROM auth_rate_limits WHERE at < $3)
         INSERT INTO auth_rate_limits (key_hash, at) VALUES ($1, $2)`,
        [hash(key), t, new Date(t.getTime() - KEEP_MS)],
      );
    },
    async reset(key) {
      await db.query("DELETE FROM auth_rate_limits WHERE key_hash = $1", [hash(key)]);
    },
  };
}
