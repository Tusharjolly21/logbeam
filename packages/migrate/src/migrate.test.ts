import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checksum, migrate, MigrationError, readMigrations, type MigrationFile, type MigrationTarget } from "./migrate.ts";

const file = (name: string, sql = `-- ${name}`): MigrationFile => ({ name, sql, checksum: checksum(sql) });

function memoryTarget(done: Record<string, string> = {}, failOn?: string) {
  const ran: string[] = [];
  const events: string[] = [];
  const target: MigrationTarget = {
    label: "mem",
    async begin() {
      events.push("lock");
      return async () => void events.push("unlock");
    },
    async applied() {
      return new Map(Object.entries(done));
    },
    async apply(f) {
      if (f.name === failOn) throw new Error("syntax error");
      ran.push(f.name);
      done[f.name] = f.checksum;
    },
  };
  return { target, ran, events, done };
}

describe("migrate", () => {
  it("runs only the files not run yet, in order, and is a no-op the second time", async () => {
    const files = [file("001_a.sql"), file("002_b.sql"), file("003_c.sql")];
    const m = memoryTarget({ "001_a.sql": files[0]!.checksum });
    expect(await migrate(m.target, files)).toEqual({ target: "mem", applied: ["002_b.sql", "003_c.sql"], upToDate: 1 });
    expect(await migrate(m.target, files)).toEqual({ target: "mem", applied: [], upToDate: 3 });
    expect(m.ran).toEqual(["002_b.sql", "003_c.sql"]);
  });

  it("refuses to run anything when a file changed after it ran", async () => {
    const m = memoryTarget({ "001_a.sql": "old-checksum" });
    await expect(migrate(m.target, [file("001_a.sql"), file("002_b.sql")])).rejects.toThrow(/001_a.sql changed after running/);
    expect(m.ran).toEqual([]);
    expect(m.events).toEqual(["lock", "unlock"]);
  });

  it("stops at the first failing file, keeps the ones before it, and releases the lock", async () => {
    const m = memoryTarget({}, "002_b.sql");
    await expect(migrate(m.target, [file("001_a.sql"), file("002_b.sql"), file("003_c.sql")])).rejects.toThrow(MigrationError);
    expect(m.ran).toEqual(["001_a.sql"]);
    expect(m.events).toEqual(["lock", "unlock"]);
  });

  it("lists without running on a dry run, and mentions files that disappeared", async () => {
    const lines: string[] = [];
    const m = memoryTarget({ "000_gone.sql": "x" });
    const r = await migrate(m.target, [file("001_a.sql")], { dryRun: true, log: (l) => lines.push(l) });
    expect(r.applied).toEqual(["001_a.sql"]);
    expect(m.ran).toEqual([]);
    expect(lines).toEqual(["mem: ran before but no longer in the folder: 000_gone.sql", "mem: would run 001_a.sql"]);
  });
});

describe("readMigrations", () => {
  it("reads numbered files in order", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mig-"));
    await writeFile(join(dir, "002_b.sql"), "B");
    await writeFile(join(dir, "001_a.sql"), "A");
    await writeFile(join(dir, "README.md"), "not sql");
    const files = await readMigrations(dir);
    expect(files.map((f) => [f.name, f.sql])).toEqual([["001_a.sql", "A"], ["002_b.sql", "B"]]);
    expect(files[0]!.checksum).toBe(checksum("A"));
  });
  it("rejects badly named and duplicate-numbered files", async () => {
    const bad = await mkdtemp(join(tmpdir(), "mig-"));
    await writeFile(join(bad, "19_x.sql"), "");
    await expect(readMigrations(bad)).rejects.toThrow(/name it like/);
    const dup = await mkdtemp(join(tmpdir(), "mig-"));
    await writeFile(join(dup, "019_x.sql"), "");
    await writeFile(join(dup, "019_y.sql"), "");
    await expect(readMigrations(dup)).rejects.toThrow(/two files are numbered 019/);
  });
  it("accepts the repository's own folders", async () => {
    const root = new URL("../../../db/", import.meta.url).pathname;
    expect((await readMigrations(root + "postgres")).length).toBeGreaterThanOrEqual(18);
    expect((await readMigrations(root + "clickhouse")).length).toBeGreaterThanOrEqual(2);
  });
});
