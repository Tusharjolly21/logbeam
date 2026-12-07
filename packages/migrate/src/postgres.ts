import type { MigrationFile, MigrationTarget } from "./migrate.ts";

/** The slice of a pg.Client the runner needs. One connection, so the lock and the work share it. */
export interface PgClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

// Any fixed number: every LogBeam migration run takes the same session lock.
const LOCK_ID = 7_316_220_041;

/**
 * Postgres: records runs in schema_migrations, takes an advisory lock so two runs (two deploys at
 * once) cannot interleave, and runs each file in a transaction with its record. A file that cannot
 * run in a transaction (CREATE INDEX CONCURRENTLY) does not belong in db/postgres.
 */
export function postgresTarget(client: PgClient): MigrationTarget {
  return {
    label: "postgres",
    async begin() {
      await client.query("SELECT pg_advisory_lock($1)", [LOCK_ID]);
      await client.query(
        `CREATE TABLE IF NOT EXISTS schema_migrations (
           name       text PRIMARY KEY,
           checksum   text NOT NULL,
           applied_at timestamptz NOT NULL DEFAULT now()
         )`,
      );
      return async () => {
        await client.query("SELECT pg_advisory_unlock($1)", [LOCK_ID]);
      };
    },
    async applied() {
      const { rows } = await client.query("SELECT name, checksum FROM schema_migrations");
      return new Map(rows.map((r) => [String(r.name), String(r.checksum)]));
    },
    async apply(file: MigrationFile) {
      await client.query("BEGIN");
      try {
        await client.query(file.sql);
        await client.query("INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)", [file.name, file.checksum]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    },
  };
}
