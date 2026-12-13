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
 * email or IP address. take() checks and counts in one locked step (038_auth_rate_limit_take.sql), so
 * a burst of simultaneous attempts cannot get past the limit; allow() and fail() are the older
 * two-step form, for counting only what failed.
 */
export function createPostgresLimiter(db: Queryable, opts: PostgresLimiterOptions): Limiter {
  if (opts.windowMs > KEEP_MS) throw new Error("createPostgresLimiter: window longer than a day");
  const now = opts.now ?? (() => new Date());
  const hash = (key: string) => createHash("sha256").update(`${opts.name}|${key}`).digest("hex");
  return {
    async take(key) {
      const t = now();
      // now() in the text keeps Cloudflare Hyperdrive from caching this SELECT: it can't tell that the
      // function writes, and only skips the cache for queries naming a known volatile function.
      const { rows } = await db.query("SELECT auth_rate_limit_take($1, $2, $3, $4, $5) AS ok, now() AS checked_at", [
        hash(key),
        t,
        new Date(t.getTime() - opts.windowMs),
        opts.max,
        new Date(t.getTime() - KEEP_MS),
      ]);
      return rows[0]?.ok === true;
    },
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
