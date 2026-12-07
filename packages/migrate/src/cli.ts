// Brings the databases up to date with db/postgres and db/clickhouse.
//   pnpm db:migrate              both databases whose settings are set
//   pnpm db:migrate --dry-run    list what would run, change nothing
// Settings: DATABASE_URL (use the direct address, not Hyperdrive or a pooler), and CLICKHOUSE_URL,
// CLICKHOUSE_USER, CLICKHOUSE_PASSWORD for a ClickHouse user allowed to create tables.
import { fileURLToPath } from "node:url";
import pg from "pg";
import { clickHouseTarget } from "./clickhouse.ts";
import { migrate, MigrationError, readMigrations } from "./migrate.ts";
import { postgresTarget } from "./postgres.ts";

const root = fileURLToPath(new URL("../../../db/", import.meta.url));
const dryRun = process.argv.includes("--dry-run");
const log = (line: string) => console.log(line);

async function main(): Promise<void> {
  const env = process.env;
  if (!env.DATABASE_URL && !env.CLICKHOUSE_URL) throw new MigrationError("Set DATABASE_URL, CLICKHOUSE_URL or both.");
  if (env.DATABASE_URL) {
    const client = new pg.Client({ connectionString: env.DATABASE_URL });
    await client.connect();
    try {
      const r = await migrate(postgresTarget(client), await readMigrations(root + "postgres"), { dryRun, log });
      log(`postgres: ${dryRun ? "would run" : "ran"} ${r.applied.length}, ${r.upToDate} already done`);
    } finally {
      await client.end();
    }
  }
  if (env.CLICKHOUSE_URL) {
    const target = clickHouseTarget({ url: env.CLICKHOUSE_URL, user: env.CLICKHOUSE_USER ?? "default", password: env.CLICKHOUSE_PASSWORD ?? "" });
    const r = await migrate(target, await readMigrations(root + "clickhouse"), { dryRun, log });
    log(`clickhouse: ${dryRun ? "would run" : "ran"} ${r.applied.length}, ${r.upToDate} already done`);
  }
}

main().catch((err) => {
  console.error(err instanceof MigrationError ? err.message : err);
  process.exit(1);
});
