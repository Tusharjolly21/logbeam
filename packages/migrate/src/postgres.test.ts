import { Client, Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, readMigrations } from "./migrate.ts";
import { postgresTarget } from "./postgres.ts";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const SCHEMA = "migrate_test";
const dir = new URL("../../../db/postgres", import.meta.url).pathname;

describe.skipIf(!url)("postgres migrations", () => {
  const connect = async () => {
    const c = new Client({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    await c.connect();
    return c;
  };
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.query(`CREATE SCHEMA ${SCHEMA}`);
    await setup.end();
  });
  afterAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await setup.end();
  });

  it("builds an empty database from every file in db/postgres, then has nothing left to do", async () => {
    const files = await readMigrations(dir);
    const c = await connect();
    try {
      const first = await migrate(postgresTarget(c), files);
      expect(first.applied).toEqual(files.map((f) => f.name));
      const again = await migrate(postgresTarget(c), files);
      expect(again).toMatchObject({ applied: [], upToDate: files.length });
      const { rows } = await c.query("SELECT to_regclass('workspace_usage') IS NOT NULL AS ok, (SELECT count(*)::int FROM schema_migrations) AS n");
      expect(rows[0]).toEqual({ ok: true, n: files.length });
    } finally {
      await c.end();
    }
  });

  it("rolls back a failing file together with its record", async () => {
    const c = await connect();
    try {
      const bad = { name: "999_bad.sql", sql: "CREATE TABLE half_done (id int); SELECT no_such_column FROM half_done;", checksum: "x" };
      await expect(migrate(postgresTarget(c), [bad])).rejects.toThrow(/999_bad.sql failed/);
      const { rows } = await c.query("SELECT to_regclass('half_done') IS NULL AS gone, (SELECT count(*)::int FROM schema_migrations WHERE name = '999_bad.sql') AS n");
      expect(rows[0]).toEqual({ gone: true, n: 0 });
    } finally {
      await c.end();
    }
  });

  it("lets only one of two simultaneous runs do the work", async () => {
    const files = [{ name: "900_slow.sql", sql: "SELECT pg_sleep(0.3); CREATE TABLE IF NOT EXISTS once_only (id int); INSERT INTO once_only VALUES (1);", checksum: "s" }];
    const [a, b] = [await connect(), await connect()];
    try {
      const [ra, rb] = await Promise.all([migrate(postgresTarget(a), files), migrate(postgresTarget(b), files)]);
      expect([ra.applied.length, rb.applied.length].sort()).toEqual([0, 1]);
      expect((await a.query("SELECT count(*)::int AS n FROM once_only")).rows[0]).toEqual({ n: 1 });
    } finally {
      await a.end();
      await b.end();
    }
  });
});
