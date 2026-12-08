import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PERSON_EVENTS } from "../persons/fixture";
import { ClickHousePrivacy } from "./clickhouse";
import { MemoryPrivacy } from "./memory";
import { deleteSubject, exportSubject } from "./service";
import type { Subject } from "./types";

/**
 * Runs the privacy export and delete SQL on a throwaway ClickHouse and checks it against the memory version:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * Skipped when the variable is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_privacy_test";
const NOW = new Date("2026-12-08T10:00:00Z");

function statements(file: string): string[] {
  const ddl = readFileSync(new URL(`../../../../db/clickhouse/${file}`, import.meta.url), "utf8")
    .replaceAll("logbeam.", `${DB}.`)
    .replace("DATABASE IF NOT EXISTS logbeam", `DATABASE IF NOT EXISTS ${DB}`);
  return ddl.split(/;\s*\n/).map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, "").trim());
}

describe.skipIf(!url)("privacy requests on ClickHouse", () => {
  const admin = url ? createClient({ url, database: "default" }) : null;
  const ch = new ClickHousePrivacy(createClient({ url, database: DB }));
  const mem = new MemoryPrivacy(PERSON_EVENTS.map((e) => ({ ...e })));
  const subjects: Subject[] = [
    { kind: "user", id: "u1" },
    { kind: "user", id: "u2" },
    { kind: "user", id: "u3" },
    { kind: "user", id: "nobody" },
    { kind: "visitor", id: "a1" },
    { kind: "visitor", id: "b1" },
  ];
  const settled = async () => {
    for (let i = 0; i < 100; i++) {
      const rs = await admin!.query({ query: `SELECT count() AS n FROM system.mutations WHERE database = '${DB}' AND is_done = 0`, format: "JSONEachRow" });
      if (Number((await rs.json<{ n: string }>())[0]!.n) === 0) return;
      await new Promise((r) => setTimeout(r, 100));
    }
  };
  const same = async (label: string) => {
    for (const site of ["s1", "s2"]) {
      for (const s of subjects) {
        expect(await exportSubject(ch, site, s, NOW), `${label} ${site} ${s.kind} ${s.id}`).toEqual(await exportSubject(mem, site, s, NOW));
      }
    }
  };

  beforeAll(async () => {
    await admin!.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    for (const file of ["001_events.sql", "005_persons.sql"]) for (const stmt of statements(file)) await admin!.command({ query: stmt });
    await admin!.insert({ table: `${DB}.events`, format: "JSONEachRow", clickhouse_settings: { date_time_input_format: "best_effort" }, values: PERSON_EVENTS });
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.close();
  });

  it("exports the same data", async () => {
    await same("before");
    expect((await exportSubject(ch, "s1", { kind: "user", id: "u1" }, NOW)).events).toHaveLength(7);
  });

  it("deletes the same rows", async () => {
    for (const s of [{ kind: "visitor", id: "b1" }, { kind: "user", id: "u1" }] as Subject[]) {
      expect(await deleteSubject(ch, "s1", s), `${s.kind} ${s.id}`).toEqual(await deleteSubject(mem, "s1", s));
      await settled();
      await same(`after ${s.id}`);
    }
    const left = await admin!.query({ query: `SELECT count() AS n FROM ${DB}.person_aliases WHERE site_id = 's1' AND visitor_id IN ('a1', 'a2')`, format: "JSONEachRow" });
    expect(Number((await left.json<{ n: string }>())[0]!.n)).toBe(0);
    expect(await deleteSubject(ch, "s1", { kind: "user", id: "u1" })).toEqual({ events: 0, links: 0, traits: 0 });
  });
});
