import { readFileSync } from "node:fs";
import { createClient } from "@clickhouse/client-web";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClickHousePersons } from "./clickhouse";
import { PAYMENT_EVENTS, PERSON_EVENTS } from "./fixture";
import { MemoryPersons } from "./memory";

/**
 * Runs db/clickhouse/005_persons.sql and the people queries on a throwaway ClickHouse, and checks them
 * against the memory version:
 *
 *   CLICKHOUSE_PARITY_URL=http://localhost:8123 pnpm --filter @logbeam/web test
 *
 * Half the events are stored before the migration (its backfill fills the people tables), half after
 * (the materialized views do). Then 006 runs, whose second backfill must change no answer, and 008 (payments
 * never name a person) runs between two halves of the payment events. Skipped when the
 * variable is not set.
 */
const url = process.env.CLICKHOUSE_PARITY_URL;
const DB = "logbeam_persons_test";

function statements(file: string): string[] {
  const ddl = readFileSync(new URL(`../../../../db/clickhouse/${file}`, import.meta.url), "utf8")
    .replaceAll("logbeam.", `${DB}.`)
    .replace("DATABASE IF NOT EXISTS logbeam", `DATABASE IF NOT EXISTS ${DB}`);
  return ddl.split(/;\s*\n/).map((s) => s.trim()).filter((s) => s.replace(/^--.*$/gm, "").trim());
}

/** A login like production's ingestion one: it may only INSERT into events. */
const WRITER = "logbeam_persons_test_writer";

describe.skipIf(!url)("people on ClickHouse", () => {
  const admin = url ? createClient({ url, database: "default" }) : null;
  const ch = new ClickHousePersons(createClient({ url, database: DB }));
  const mem = new MemoryPersons(PERSON_EVENTS);

  const insert = (rows: typeof PERSON_EVENTS) =>
    admin!.insert({ table: `${DB}.events`, format: "JSONEachRow", clickhouse_settings: { date_time_input_format: "best_effort" }, values: rows });

  beforeAll(async () => {
    await admin!.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    for (const stmt of statements("001_events.sql")) await admin!.command({ query: stmt });
    const half = Math.floor(PERSON_EVENTS.length / 2);
    await insert(PERSON_EVENTS.slice(0, half));
    for (const stmt of statements("005_persons.sql")) await admin!.command({ query: stmt });
    await insert(PERSON_EVENTS.slice(half));
    for (const stmt of statements("006_persons_definer.sql")) await admin!.command({ query: stmt });
    // Payments stored before 008 went through the old view, which made people of customer ids; 008 must undo
    // that, and the view it leaves must ignore the payments stored after it.
    await insert(PAYMENT_EVENTS.slice(0, 4));
    expect(await ch.personOf("s3", "p1")).toBe("cus_guest");
    for (const stmt of statements("008_persons_without_payments.sql")) await admin!.command({ query: stmt });
    await insert(PAYMENT_EVENTS.slice(4));
  }, 60_000);

  afterAll(async () => {
    await admin?.command({ query: `DROP DATABASE IF EXISTS ${DB}` });
    await admin?.command({ query: `DROP USER IF EXISTS ${WRITER}` }).catch(() => {});
    await admin?.close();
  });

  it("lists and searches people", async () => {
    for (const site of ["s1", "s2", "none"]) {
      for (const [limit, offset] of [[10, 0], [1, 0], [1, 1], [2, 2]] as const) {
        expect(await ch.list(site, { limit, offset }), `${site} ${limit} ${offset}`).toEqual(await mem.list(site, { limit, offset }));
      }
    }
    for (const search of ["U1", "acme", "pro", "free", "beta", "enterprise", "zzz"]) {
      expect(await ch.list("s1", { search, limit: 10, offset: 0 }), search).toEqual(await mem.list("s1", { search, limit: 10, offset: 0 }));
    }
    expect((await ch.list("s1", { limit: 10, offset: 0 })).map((p) => p.personId)).toEqual(["u3", "u2", "u1"]);
  });

  it("reads one person", async () => {
    for (const [site, person] of [["s1", "u1"], ["s1", "u2"], ["s1", "u3"], ["s1", "nobody"], ["s2", "u1"]] as const) {
      expect(await ch.get(site, person), `${site} ${person}`).toEqual(await mem.get(site, person));
    }
    expect((await ch.get("s1", "u1"))?.properties).toEqual({ plan: "pro", seats: 1 });
  });

  it("reads a person's events and finds the person of an anonymous id", async () => {
    for (const person of ["u1", "u2", "u3"]) {
      for (const [limit, offset] of [[10, 0], [2, 1]] as const) {
        expect(await ch.events("s1", person, limit, offset), `${person} ${limit} ${offset}`).toEqual(await mem.events("s1", person, limit, offset));
      }
    }
    for (const visitor of ["a1", "a2", "a3", "user:u3", "b1", "z1"]) expect(await ch.personOf("s1", visitor), visitor).toBe(await mem.personOf("s1", visitor));
  });

  it("never makes a person of a payment provider's customer id (008)", async () => {
    const mem3 = new MemoryPersons(PAYMENT_EVENTS);
    expect(await ch.list("s3", { limit: 10, offset: 0 })).toEqual(await mem3.list("s3", { limit: 10, offset: 0 }));
    expect((await ch.list("s3", { limit: 10, offset: 0 })).map((p) => p.personId)).toEqual(["u6", "u5"]);
    for (const person of ["u5", "u6", "cus_guest", "cus_never_signed_in"]) expect(await ch.get("s3", person), person).toEqual(await mem3.get("s3", person));
    for (const visitor of ["p1", "p2", "p3"]) expect(await ch.personOf("s3", visitor), visitor).toBe(await mem3.personOf("s3", visitor));
  });

  it("reads a few traits of several people at once", async () => {
    for (const keys of [["plan"], ["plan", "seats", "company"], ["nope"], []]) {
      expect(await ch.traitsOf("s1", ["u1", "u2", "u3", "nobody"], keys), keys.join()).toEqual(await mem.traitsOf("s1", ["u1", "u2", "u3", "nobody"], keys));
    }
    expect(await ch.traitsOf("s1", [], ["plan"])).toEqual({});
    expect((await ch.traitsOf("s1", ["u1"], ["plan", "seats"])).u1).toEqual({ plan: "pro", seats: 1 });
  });

  it("fills people from inserts by a login that may only insert into events (006)", async (ctx) => {
    try {
      await admin!.command({ query: `CREATE USER IF NOT EXISTS ${WRITER} IDENTIFIED WITH no_password` });
      await admin!.command({ query: `GRANT INSERT ON ${DB}.events TO ${WRITER}` });
    } catch {
      // This server's admin cannot manage users (no access_management): nothing to compare with production.
      ctx.skip();
    }
    const writer = createClient({ url, username: WRITER, password: "", database: DB });
    try {
      const rows = [
        { ...PERSON_EVENTS[0]!, event_id: "w1", site_id: "s9", visitor_id: "w-anon" },
        { ...identifyRow(), event_id: "w2", site_id: "s9", visitor_id: "w-anon", user_id: "w-user", props: JSON.stringify({ plan: "team" }) },
      ];
      await writer.insert({ table: `${DB}.events`, format: "JSONEachRow", clickhouse_settings: { date_time_input_format: "best_effort" }, values: rows });
    } finally {
      await writer.close();
    }
    expect((await ch.list("s9", { limit: 10, offset: 0 })).map((p) => p.personId)).toEqual(["w-user"]);
    expect(await ch.traitsOf("s9", ["w-user"], ["plan"])).toEqual({ "w-user": { plan: "team" } });
  });
});

/** An identify row of the fixture, to copy. */
function identifyRow() {
  const row = PERSON_EVENTS.find((e) => e.type === "identify");
  if (!row) throw new Error("fixture has no identify event");
  return row;
}
