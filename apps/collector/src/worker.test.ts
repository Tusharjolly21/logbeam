import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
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

  it("needs only the hash secret when Hyperdrive and the events queue are bound", async () => {
    const { made, makePool } = fakePools();
    const queue = { send: async () => {}, sendBatch: async () => {} };
    const slim = { LOGBEAM_HASH_SECRET: "x".repeat(32), HYPERDRIVE: env.HYPERDRIVE, EVENTS_QUEUE: queue };
    const res = await createWorker(makePool).fetch(event("lb_live_eeeeeeeeeeeeeeeeeeeeeeee"), slim, ctx());
    expect(res.status).toBe(401);
    expect(made[0]!.connectionString).toBe("postgres://hyperdrive/db");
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

describe("collector Worker with the events queue", () => {
  const key = "lb_live_qqqqqqqqqqqqqqqqqqqqqqqq";
  const site = { id: "s1", workspace_id: "w1", domain: "shop.example.com", name: "Shop", public_key: key, mode: "private", allowed_origins: ["https://shop.example.com"], timezone: "UTC", created_at: new Date() };
  const makePool = () =>
    ({ query: async (text: string) => ({ rows: text.includes("public_key") ? [site] : [] }), connect: async () => Promise.reject(new Error("no")), end: async () => {} }) as unknown as Pool;
  const pageview = () =>
    new Request("https://collect.logbeam.io/v1/events", {
      method: "POST",
      headers: { origin: "https://shop.example.com", "x-logbeam-key": key, "cf-connecting-ip": "9.9.9.9", "user-agent": "Mozilla/5.0 (Macintosh) Chrome/131.0 Safari/537.36" },
      body: JSON.stringify({ schema_version: 1, events: [{ event_id: "123e4567-e89b-42d3-a456-426614174000", type: "pageview", url: "https://shop.example.com/pricing" }] }),
    });

  it("puts accepted rows on the queue instead of writing to ClickHouse", async () => {
    const sent: unknown[] = [];
    const res = await createWorker(makePool).fetch(pageview(), { ...env, EVENTS_QUEUE: { send: async (body) => void sent.push(body) } }, ctx());
    expect(res.status).toBe(202);
    expect(sent).toEqual([{ v: 1, rows: [expect.objectContaining({ site_id: "s1", path: "/pricing", type: "pageview" })] }]);
  });

  it("answers 503 when the queue refuses, so the client can retry", async () => {
    const res = await createWorker(makePool).fetch(pageview(), { ...env, EVENTS_QUEUE: { send: async () => Promise.reject(new Error("queue down")) } }, ctx());
    expect(res.status).toBe(503);
  });

  it("keeps counting visits from the shared site settings while Postgres is down", async () => {
    const kept = new Map<string, string>();
    const bindings = (sent: unknown[]) => ({
      ...env,
      EVENTS_QUEUE: { send: async (body: unknown) => void sent.push(body) },
      SITE_SETTINGS: { get: async (k: string) => kept.get(k) ?? null, put: async (k: string, v: string) => void kept.set(k, v) },
    });
    expect((await createWorker(makePool).fetch(pageview(), bindings([]), ctx())).status).toBe(202);

    // A new instance, as Cloudflare starts all day, with nothing in memory and no database.
    const query = vi.fn(async () => Promise.reject(new Error("compute time quota exceeded")));
    const downPool = () => ({ query, connect: query, end: async () => {} }) as unknown as Pool;
    const sent: unknown[] = [];
    const res = await createWorker(downPool).fetch(pageview(), bindings(sent), ctx());
    expect(res.status).toBe(202);
    expect(sent).toEqual([{ v: 1, rows: [expect.objectContaining({ site_id: "s1", path: "/pricing" })] }]);
    expect(query).not.toHaveBeenCalled();
  });
});
