import type { Pool } from "pg";
import { describe, expect, it } from "vitest";
import { createWorker, rateLimit } from "./worker";

const env = {
  DATABASE_URL: "postgres://direct/db",
  CLICKHOUSE_URL: "http://clickhouse.invalid",
  LOGBEAM_HASH_SECRET: "x".repeat(32),
  HYPERDRIVE: { connectionString: "postgres://hyperdrive/db" },
};

/** A pool that records what it was asked, standing in for pg on Hyperdrive. */
function fakePools() {
  const made: { connectionString: string; queries: string[]; ended: boolean }[] = [];
  const makePool = (connectionString: string) => {
    const rec = { connectionString, queries: [] as string[], ended: false };
    made.push(rec);
    return {
      query: async (text: string) => {
        rec.queries.push(text);
        return { rows: [] };
      },
      connect: async () => {
        throw new Error("no transactions here");
      },
      end: async () => {
        rec.ended = true;
      },
    } as unknown as Pool;
  };
  return { made, makePool };
}

const ctx = () => {
  const pending: Promise<unknown>[] = [];
  return { pending, waitUntil: (p: Promise<unknown>) => void pending.push(p) };
};

const event = (key: string) =>
  new Request("https://collect.logbeam.io/v1/events", {
    method: "POST",
    headers: { origin: "https://shop.example.com", "x-logbeam-key": key, "cf-connecting-ip": "9.9.9.9" },
    body: JSON.stringify({ schema_version: 1, events: [] }),
  });

describe("collector Worker", () => {
  it("answers health checks without touching the database", async () => {
    const { made, makePool } = fakePools();
    const res = await createWorker(makePool).fetch(new Request("https://collect.logbeam.io/healthz"), env, ctx());
    expect(await res.text()).toBe("ok");
    expect(made).toHaveLength(0);
  });

  it("opens one Hyperdrive pool per request, queries through it, and closes it after", async () => {
    const { made, makePool } = fakePools();
    const worker = createWorker(makePool);
    for (const key of ["lb_live_aaaaaaaaaaaaaaaaaaaaaaaa", "lb_live_bbbbbbbbbbbbbbbbbbbbbbbb"]) {
      const c = ctx();
      expect((await worker.fetch(event(key), env, c)).status).toBe(401);
      await Promise.all(c.pending);
    }
    expect(made).toHaveLength(2);
    expect(made.every((p) => p.connectionString === "postgres://hyperdrive/db" && p.ended && p.queries.length === 1)).toBe(true);
  });

  it("keeps site lookups cached across requests", async () => {
    const { made, makePool } = fakePools();
    const worker = createWorker(makePool);
    for (let i = 0; i < 2; i++) await worker.fetch(event("lb_live_cccccccccccccccccccccccc"), env, ctx());
    expect(made.map((p) => p.queries.length)).toEqual([1, 0]);
  });

  it("falls back to DATABASE_URL without Hyperdrive, and fails loudly on missing settings", async () => {
    const { made, makePool } = fakePools();
    await createWorker(makePool).fetch(event("lb_live_dddddddddddddddddddddddd"), { ...env, HYPERDRIVE: undefined }, ctx());
    expect(made[0]!.connectionString).toBe("postgres://direct/db");
    const broken = await createWorker(makePool).fetch(event("lb_live_x"), { DATABASE_URL: "postgres://x" }, ctx());
    expect(broken.status).toBe(500);
  });
});

describe("rateLimit", () => {
  it("is off without the binding", () => {
    expect(rateLimit(undefined)).toBeUndefined();
  });
  it("keys the count by site and address and follows the binding's answer", async () => {
    const keys: string[] = [];
    const allow = rateLimit({ limit: async ({ key }) => (keys.push(key), { success: keys.length <= 2 }) })!;
    expect(await allow("site1", "9.9.9.9")).toBe(true);
    expect(await allow("site1", "9.9.9.9")).toBe(true);
    expect(await allow("site1", "9.9.9.9")).toBe(false);
    expect(keys).toEqual(["site1|9.9.9.9", "site1|9.9.9.9", "site1|9.9.9.9"]);
  });
  it("lets requests through when the limiter itself fails", async () => {
    const allow = rateLimit({ limit: async () => { throw new Error("down"); } })!;
    expect(await allow("site1", "9.9.9.9")).toBe(true);
  });
});
