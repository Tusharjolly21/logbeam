import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { sign } from "@logbeam/shared";
import {
  createPostgresExclusionStore,
  createPostgresRevenueKeyStore,
  createPostgresRevenueWebhookStore,
  createPostgresSiteStore,
  createRevenueKeyService,
  createRevenueWebhookService,
  createSecretBox,
  createSiteService,
  parseExclusion,
} from "@logbeam/sites";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildDeps, readConfig, type RuntimeConfig } from "./runtime";
import { createHandler } from "./server";

describe("readConfig", () => {
  const base = { DATABASE_URL: "postgres://x", CLICKHOUSE_URL: "http://ch:8123", LOGBEAM_HASH_SECRET: "s".repeat(32) };
  it("fails fast on missing or weak settings", () => {
    expect(() => readConfig({})).toThrow(/DATABASE_URL, CLICKHOUSE_URL, LOGBEAM_HASH_SECRET/);
    expect(() => readConfig({ ...base, LOGBEAM_HASH_SECRET: "short" })).toThrow(/32/);
    // On Cloudflare, Hyperdrive and the events queue stand in for DATABASE_URL and the ClickHouse settings.
    expect(() => readConfig({ LOGBEAM_HASH_SECRET: "x".repeat(32) }, { database: true })).toThrow(/missing CLICKHOUSE_URL$/);
    expect(() => readConfig({ LOGBEAM_HASH_SECRET: "x".repeat(32) }, { eventsQueue: true })).toThrow(/missing DATABASE_URL$/);
    expect(readConfig({ LOGBEAM_HASH_SECRET: "x".repeat(32) }, { database: true, eventsQueue: true })).toMatchObject({ databaseUrl: "", clickhouse: { url: "" } });
  });
  it("defaults to no plan limits and a 60s site cache", () => {
    expect(readConfig(base)).toMatchObject({ port: 8787, billing: false, siteCacheMs: 600_000, clickhouse: { user: "default", database: "logbeam" } });
    expect(readConfig({ ...base, LOGBEAM_BILLING: "1", LOGBEAM_SITE_CACHE_MS: "0" })).toMatchObject({ billing: true, siteCacheMs: 0 });
  });
  it("turns provider webhooks on only with a valid 32-byte secrets key", () => {
    expect(readConfig(base).secretsKey).toBeNull();
    const key = randomBytes(32);
    expect(readConfig({ ...base, LOGBEAM_SECRETS_KEY: key.toString("base64") }).secretsKey?.equals(key)).toBe(true);
    expect(() => readConfig({ ...base, LOGBEAM_SECRETS_KEY: "too-short" })).toThrow(/LOGBEAM_SECRETS_KEY/);
  });
  it("writes through ingestd only when INGESTD_URL is set, with its token", () => {
    expect(readConfig(base).ingestd).toBeNull();
    expect(readConfig({ ...base, INGESTD_URL: "http://ingestd:8790", INGESTD_TOKEN: "t".repeat(32) }).ingestd).toEqual({ url: "http://ingestd:8790", token: "t".repeat(32) });
    expect(() => readConfig({ ...base, INGESTD_URL: "http://ingestd:8790" })).toThrow(/INGESTD_TOKEN/);
    expect(() => readConfig({ ...base, INGESTD_URL: "http://ingestd:8790", INGESTD_TOKEN: "short" })).toThrow(/INGESTD_TOKEN/);
  });
});

// End to end over HTTP: real Postgres (own schema, so it can run beside other packages' tests),
// a fake ClickHouse that records inserts and refuses anything else (the collector only writes).
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("collector server", () => {
  const ORIGIN = "https://example.com";
  let pool: Pool;
  let ch: Server;
  let chUrl = "";
  const inserted: Record<string, unknown>[] = [];
  let chDown = false;
  let reads = 0;
  const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");

  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS collector_test CASCADE; CREATE SCHEMA collector_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=collector_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "003_billing.sql", "023_subscription_changes.sql", "007_revenue_keys.sql", "009_site_timezone.sql", "014_revenue_webhooks.sql", "015_stripe_webhooks.sql", "016_polar_webhooks.sql", "018_workspace_usage.sql", "029_site_exclusions.sql", "034_site_health.sql", "040_auto_own_visits.sql"]) await pool.query(sql(f));

    ch = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        if (chDown) return void res.writeHead(500).end();
        if (req.url?.includes("INSERT")) {
          for (const line of body.split("\n").filter(Boolean)) inserted.push(JSON.parse(line));
          return void res.writeHead(200).end();
        }
        reads++;
        res.writeHead(400).end("the collector should not read from ClickHouse");
      });
    });
    await new Promise<void>((r) => ch.listen(0, r));
    chUrl = `http://127.0.0.1:${(ch.address() as AddressInfo).port}`;
  });

  beforeEach(async () => {
    inserted.length = 0;
    chDown = false;
    await pool.query("TRUNCATE workspace_usage, subscriptions, sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
  });

  afterAll(async () => {
    await pool?.end();
    await new Promise((r) => ch?.close(r));
  });

  async function start(cfg: Partial<RuntimeConfig> = {}, db: Pool = pool) {
    const config: RuntimeConfig = {
      port: 0,
      databaseUrl: url!,
      clickhouse: { url: chUrl, user: "default", password: "", database: "logbeam" },
      hashSecret: "h".repeat(32),
      billing: false,
      siteCacheMs: 60_000,
      secretsKey: null,
      ingestd: null,
      ...cfg,
    };
    const logs: string[] = [];
    const server = createServer(createHandler(buildDeps(config, db, (m) => logs.push(m))));
    await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    let n = 0;
    const send = (key: string, origin = ORIGIN) =>
      fetch(`${base}/v1/events?key=${key}`, {
        method: "POST",
        headers: { origin, "content-type": "text/plain", "user-agent": "Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605" },
        body: JSON.stringify({
          schema_version: 1,
          events: [{ event_id: `123e4567-e89b-42d3-a456-${String(++n).padStart(12, "0")}`, type: "pageview", url: `${origin}/pricing` }],
        }),
      });
    return { send, base, logs, close: () => new Promise((r) => server.close(r)) };
  }

  const svc = () => createSiteService(createPostgresSiteStore(pool));
  async function newSite(domain = "example.com") {
    const r = await svc().create("w1", { domain }, { maxSites: 10 });
    if (!r.ok) throw new Error(r.error);
    return r.value;
  }

  it("records a refused origin for the site's owner, once per few minutes", async () => {
    const app = await start();
    const site = await newSite();
    expect((await app.send(site.publicKey, "https://shop.example.com")).status).toBe(403);
    expect((await app.send(site.publicKey, "https://shop.example.com")).status).toBe(403);
    const { rows } = await pool.query("SELECT signal, detail, seen FROM site_signals WHERE site_id = $1", [site.id]);
    expect(rows).toEqual([{ signal: "origin_not_allowed", detail: "https://shop.example.com", seen: "1" }]);
    expect(app.logs).toEqual([]);
    await app.close();
  });

  it("accepts events for a site created after startup and writes them to ClickHouse", async () => {
    const app = await start();
    const site = await newSite();
    const res = await app.send(site.publicKey);
    expect(res.status).toBe(202);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ site_id: site.id, path: "/pricing", type: "pageview" });
    expect((await app.send(site.publicKey, "https://evil.com")).status).toBe(403);
    expect((await app.send("lb_live_AAAAAAAAAAAAAAAAAAAAAAAA")).status).toBe(401);
    await app.close();
  });

  it("takes a purchase with the site's revenue key, and not after the key is revoked", async () => {
    const app = await start({ siteCacheMs: 0 });
    const site = await (async () => {
      const r = await svc().create("w1", { domain: "shop.example.com", mode: "product" }, { maxSites: 10 });
      if (!r.ok) throw new Error(r.error);
      return r.value;
    })();
    const keys = createRevenueKeyService(createPostgresSiteStore(pool), createPostgresRevenueKeyStore(pool));
    const made = await keys.rotate("w1", site.id);
    if (!made.ok) throw new Error("rotate");
    const pay = (key: string) =>
      fetch(`${app.base}/v1/revenue`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ events: [{ type: "purchase", order_id: "ord_1", amount_cents: 4900, currency: "USD", anonymous_id: "anon-9" }] }),
      });
    expect((await pay(made.value.key)).status).toBe(202);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ site_id: site.id, type: "purchase", visitor_id: "anon-9" });
    expect(JSON.parse(String(inserted[0]!.props))).toMatchObject({ amount_cents: 4900, currency: "USD", order_id: "ord_1" });
    expect((await pay(site.publicKey)).status).toBe(401); // the public key cannot record revenue
    await keys.revoke("w1", site.id);
    expect((await pay(made.value.key)).status).toBe(401);
    expect(inserted).toHaveLength(1);
    await app.close();
  });

  it("takes a signed Dodo payment for a connected site, and not after it is disconnected", async () => {
    const key = randomBytes(32);
    const app = await start({ secretsKey: key });
    const r = await svc().create("w1", { domain: "pay.example.com", mode: "product" }, { maxSites: 10 });
    if (!r.ok) throw new Error(r.error);
    const webhooks = createRevenueWebhookService(createPostgresSiteStore(pool), createPostgresRevenueWebhookStore(pool), createSecretBox(key));
    const secret = "whsec_" + randomBytes(24).toString("base64");
    const made = await webhooks.createEndpoint("w1", r.value.id, "dodo");
    if (!made.ok) throw new Error(made.error);
    await webhooks.saveSecret("w1", r.value.id, "dodo", secret);
    const body = JSON.stringify({
      type: "payment.succeeded",
      data: { payment_id: "pay_1", total_amount: 4900, currency: "USD", created_at: new Date().toISOString(), metadata: { logbeam_visitor_id: "anon-3" }, customer: { customer_id: "cus_1" } },
    });
    const deliver = async () => {
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = await sign(secret, "msg_1", ts, body);
      return fetch(`${app.base}/v1/webhooks/dodo/${made.value.webhookId}`, {
        method: "POST",
        headers: { "content-type": "application/json", "webhook-id": "msg_1", "webhook-timestamp": ts, "webhook-signature": `v1,${sig}` },
        body,
      });
    };
    expect((await deliver()).status).toBe(202);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ site_id: r.value.id, type: "purchase", visitor_id: "anon-3", user_id: "cus_1" });
    await webhooks.disconnect("w1", r.value.id, "dodo");
    expect((await deliver()).status).toBe(404);
    expect(inserted).toHaveLength(1);
    await app.close();
  });

  it.each([
    [60_000, 1],
    [0, 21], // control: without the cache every event reads the sites table
  ])("with a %ims site cache, 21 events make %i site queries", async (siteCacheMs, expected) => {
    let siteQueries = 0;
    const counting = Object.assign(Object.create(pool), {
      query: (text: string, params?: unknown[]) => {
        if (/FROM sites WHERE public_key/.test(text)) siteQueries++;
        return pool.query(text, params);
      },
    });
    const app = await start({ siteCacheMs }, counting);
    const site = await newSite();
    for (let i = 0; i < 21; i++) expect((await app.send(site.publicKey)).status).toBe(202);
    expect(siteQueries).toBe(expected);
    await app.close();
  });

  it("rejects a deleted site once the cache expires", async () => {
    const app = await start({ siteCacheMs: 50 });
    const site = await newSite();
    expect((await app.send(site.publicKey)).status).toBe(202);
    await svc().remove("w1", site.id);
    await new Promise((r) => setTimeout(r, 80));
    expect((await app.send(site.publicKey)).status).toBe(401);
    await app.close();
  });

  it("applies an exclusion rule saved after startup once the cache expires", async () => {
    const app = await start({ siteCacheMs: 50 });
    const site = await newSite();
    expect(await (await app.send(site.publicKey)).json()).toEqual({ accepted: 1, receipt_version: 1 });
    const rule = parseExclusion("path", "/pricing");
    if (!rule.ok) throw new Error(rule.error);
    expect(await createPostgresExclusionStore(pool).add(site.id, rule.value)).toMatchObject({ ok: true });
    await new Promise((r) => setTimeout(r, 80));
    const res = await app.send(site.publicKey);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ accepted: 0, receipt_version: 1 });
    expect(inserted).toHaveLength(1);
    await app.close();
  });

  it("answers 503 when ClickHouse is down so the browser retries", async () => {
    const app = await start();
    const site = await newSite();
    chDown = true;
    const res = await app.send(site.publicKey);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("5");
    await app.close();
  });

  it("applies plan limits when billing is on", async () => {
    const app = await start({ billing: true });
    const site = await newSite();
    // No trial or subscription: zero allowance, so the hard cap is reached.
    expect((await app.send(site.publicKey)).status).toBe(402);
    await app.close();

    // A card trial on the 300K plan, as the Dodo webhook stores it after checkout.
    await pool.query(
      `INSERT INTO subscriptions (workspace_id, plan_id, billing_interval, status, provider, provider_subscription_id, trial_ends_at, current_period_end, last_event_at)
       VALUES ('w1', '300k', 'month', 'active', 'dodo', 'sub_1', now() + interval '14 days', now() + interval '14 days', now())`,
    );
    const app2 = await start({ billing: true });
    expect((await app2.send(site.publicKey)).status).toBe(202);
    await app2.close();

    // The website saved a count past the trial's hard cap: events are refused, from Postgres alone.
    const { DEFAULT_CATALOG, SOFT_LIMIT_POLICY, usagePeriod } = await import("@logbeam/billing");
    const trialPlan = DEFAULT_CATALOG.plans.find((p) => p.id === "300k")!;
    const cap = Math.floor(trialPlan.monthlyEvents * SOFT_LIMIT_POLICY.hardCapAt);
    await pool.query("INSERT INTO workspace_usage (workspace_id, period_start, events, counted_at) VALUES ('w1', $1, $2, now())", [usagePeriod(new Date()).start.toISOString().slice(0, 10), cap]);
    const app3 = await start({ billing: true });
    expect((await app3.send(site.publicKey)).status).toBe(402);
    await app3.close();
    expect(reads).toBe(0);
  });

  it("serves health checks", async () => {
    const app = await start();
    expect(await (await fetch(`${app.base}/healthz`)).text()).toBe("ok");
    await app.close();
  });
});
