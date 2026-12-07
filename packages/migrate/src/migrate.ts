import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/** One numbered SQL file from db/postgres or db/clickhouse. */
export interface MigrationFile {
  name: string;
  sql: string;
  /** SHA-256 of the file, to notice a file edited after it ran. */
  checksum: string;
}

/** A database the runner can bring up to date. */
export interface MigrationTarget {
  readonly label: string;
  /** Creates the bookkeeping table if needed and holds off other runners until the returned release. */
  begin(): Promise<() => Promise<void>>;
  /** Files already run: name to checksum. */
  applied(): Promise<Map<string, string>>;
  /** Runs the file and records it. Where the database allows, both happen together or not at all. */
  apply(file: MigrationFile): Promise<void>;
}

export interface MigrateOptions {
  dryRun?: boolean;
  log?: (line: string) => void;
}

export interface MigrateReport {
  target: string;
  applied: string[];
  upToDate: number;
}

export class MigrationError extends Error {}

const FILE_RE = /^\d{3}_[a-z0-9_]+\.sql$/;

export const checksum = (sql: string) => createHash("sha256").update(sql).digest("hex");

/** Reads the numbered .sql files of a folder, in order. Anything else in it is an error, so a typo cannot be skipped silently. */
export async function readMigrations(dir: string): Promise<MigrationFile[]> {
  const names = (await readdir(dir)).filter((n) => n.endsWith(".sql")).sort();
  const files: MigrationFile[] = [];
  for (const name of names) {
    if (!FILE_RE.test(name)) throw new MigrationError(`${dir}/${name}: name it like 019_short_name.sql`);
    const sql = await readFile(join(dir, name), "utf8");
    files.push({ name, sql, checksum: checksum(sql) });
  }
  const numbers = files.map((f) => f.name.slice(0, 3));
  const dup = numbers.find((n, i) => numbers.indexOf(n) !== i);
  if (dup) throw new MigrationError(`${dir}: two files are numbered ${dup}`);
  return files;
}

/**
 * Runs, in order, the files the target has not run yet. Refuses to run anything when a file that
 * already ran has been edited since: change the schema with a new file instead.
 */
export async function migrate(target: MigrationTarget, files: MigrationFile[], opts: MigrateOptions = {}): Promise<MigrateReport> {
  const log = opts.log ?? (() => {});
  const release = await target.begin();
  try {
    const done = await target.applied();
    const edited = files.filter((f) => done.has(f.name) && done.get(f.name) !== f.checksum).map((f) => f.name);
    if (edited.length) throw new MigrationError(`${target.label}: ${edited.join(", ")} changed after running. Put the change in a new file.`);
    const unknown = [...done.keys()].filter((n) => !files.some((f) => f.name === n));
    if (unknown.length) log(`${target.label}: ran before but no longer in the folder: ${unknown.join(", ")}`);

    const todo = files.filter((f) => !done.has(f.name));
    for (const file of todo) {
      if (opts.dryRun) {
        log(`${target.label}: would run ${file.name}`);
        continue;
      }
      log(`${target.label}: running ${file.name}`);
      try {
        await target.apply(file);
      } catch (err) {
        throw new MigrationError(`${target.label}: ${file.name} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return { target: target.label, applied: todo.map((f) => f.name), upToDate: files.length - todo.length };
  } finally {
    await release();
  }
}
