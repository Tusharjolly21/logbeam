import type { MigrationFile, MigrationTarget } from "./migrate.ts";

export interface ClickHouseSettings {
  url: string;
  user: string;
  password: string;
}

/** The SQL files hold several statements; ClickHouse's HTTP interface takes one per request. */
export function splitStatements(sql: string): string[] {
  const withoutComments = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  return withoutComments
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * ClickHouse: records runs in logbeam.schema_migrations. ClickHouse has no transactions or session
 * locks, so a file that fails halfway is not recorded and runs again next time (every file uses
 * IF NOT EXISTS for that reason), and two runs must not overlap: run migrations from one place.
 */
export function clickHouseTarget(cfg: ClickHouseSettings, fetchImpl: typeof fetch = fetch): MigrationTarget {
  const auth = `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`;
  async function run(statement: string, params: Record<string, string> = {}): Promise<string> {
    const qs = new URLSearchParams(Object.fromEntries(Object.entries(params).map(([k, v]) => [`param_${k}`, v])));
    const res = await fetchImpl(`${cfg.url.replace(/\/$/, "")}/?${qs}`, { method: "POST", headers: { authorization: auth }, body: statement });
    const text = await res.text();
    if (!res.ok) throw new Error(`ClickHouse answered ${res.status}: ${text.slice(0, 300)}`);
    return text;
  }
  return {
    label: "clickhouse",
    async begin() {
      await run("CREATE DATABASE IF NOT EXISTS logbeam");
      await run(
        `CREATE TABLE IF NOT EXISTS logbeam.schema_migrations
         (name String, checksum String, applied_at DateTime DEFAULT now())
         ENGINE = ReplacingMergeTree ORDER BY name`,
      );
      return async () => {};
    },
    async applied() {
      const text = await run("SELECT name, checksum FROM logbeam.schema_migrations FINAL FORMAT JSONEachRow");
      const rows = text.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { name: string; checksum: string });
      return new Map(rows.map((r) => [r.name, r.checksum]));
    },
    async apply(file: MigrationFile) {
      for (const statement of splitStatements(file.sql)) await run(statement);
      await run("INSERT INTO logbeam.schema_migrations (name, checksum) VALUES ({name:String}, {checksum:String})", { name: file.name, checksum: file.checksum });
    },
  };
}
