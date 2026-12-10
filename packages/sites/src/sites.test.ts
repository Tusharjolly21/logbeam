import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createMemorySiteStore,
  createCrawlerKeyService,
  createPostgresCrawlerKeyStore,
  createPostgresRevenueKeyStore,
  createPostgresRevenueWebhookStore,
  createPostgresShareLinkStore,
  createPostgresSiteStore,
  createRevenueKeyService,
  createRevenueWebhookLookup,
  createRevenueWebhookService,
  createSecretBox,
  createShareLinkService,
  hashRevenueKey,
  createSiteService,
  defaultOrigins,
  installSnippet,
  normalizeDomain,
  isTimeZone,
  parseOrigins,
  type SiteDirectory,
  type SiteRef,
  type SiteStore,
} from "./index";

describe("normalizeDomain", () => {
  it.each([
    ["example.com", "example.com"],
    ["  https://WWW.Example.com/pricing?x=1 ", "example.com"],
    ["example.com.", "example.com"],
    ["shop.example.co.uk", "shop.example.co.uk"],
    ["localhost", "localhost"],
  ])("accepts %s", (input, out) => expect(normalizeDomain(input)).toBe(out));

  it.each(["", "example", "1.2.3.4", "example.com:8080", "-bad.com", "ex ample.com", "javascript:alert(1)", "user@example.com"])(
    "rejects %s",
    (input) => expect(normalizeDomain(input)).toBeNull(),
  );
});

describe("origins", () => {
  it("defaults to apex and www", () => {
    expect(defaultOrigins("www.example.com")).toEqual(["https://example.com", "https://www.example.com"]);
    expect(defaultOrigins("localhost")).toEqual(["http://localhost"]);
  });
  it("parses and dedupes", () => {
    expect(parseOrigins("https://a.com\nhttps://a.com, http://localhost:3000")).toEqual({ ok: true, value: ["https://a.com", "http://localhost:3000"] });
    expect(parseOrigins("https://a.com/path").ok).toBe(false);
    expect(parseOrigins("ftp://a.com").ok).toBe(false);
    expect(parseOrigins(" ").ok).toBe(false);
  });
});

describe("installSnippet", () => {
  it("matches the embed script's attributes", () => {
    expect(installSnippet({ publicKey: "lb_live_abc", mode: "private" })).toBe(
      '<script defer src="https://cdn.logbeam.io/script.js" data-key="lb_live_abc"></script>',
    );
    expect(installSnippet({ publicKey: "lb_live_abc", mode: "product" })).toContain('data-mode="product"');
  });
});

function serviceTests(name: string, makeStore: () => Promise<SiteStore & SiteDirectory>) {
  describe(name, () => {
    let store: SiteStore & SiteDirectory;
    beforeEach(async () => {
      store = await makeStore();
    });

    it("creates, lists, updates and deletes within a workspace", async () => {
      const svc = createSiteService(store);
      const r = await svc.create("w1", { domain: "https://Example.com/" }, { maxSites: 5 });
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.value).toMatchObject({ domain: "example.com", name: "example.com", mode: "private", allowedOrigins: ["https://example.com", "https://www.example.com"] });
      expect(r.value.publicKey).toMatch(/^lb_live_[A-Za-z0-9_-]{24}$/);
      expect((await svc.list("w1")).map((s) => s.id)).toEqual([r.value.id]);
      expect(await svc.get("w2", r.value.id)).toBeNull(); // other workspace cannot see it

      expect(await svc.update("w1", r.value.id, { name: "Marketing", mode: "product", allowedOrigins: "https://example.com\nhttp://localhost:3000" })).toEqual({ ok: true, value: true });
      expect(await svc.update("w2", r.value.id, { name: "x", mode: "private", allowedOrigins: "https://x.com" })).toEqual({ ok: false, error: "not_found" });
      expect(await svc.forCollector(r.value.publicKey)).toEqual({ id: r.value.id, mode: "product", allowedOrigins: ["https://example.com", "http://localhost:3000"] });
      expect(await store.getWorkspaceIdForSite(r.value.id)).toBe("w1");
      expect(await store.listSiteIds("w1")).toEqual([r.value.id]);

      expect(await svc.remove("w2", r.value.id)).toBe(false);
      expect(await svc.remove("w1", r.value.id)).toBe(true);
      expect(await svc.forCollector(r.value.publicKey)).toBeNull();
    });

    it("lists every site of every workspace for maintenance jobs", async () => {
      const svc = createSiteService(store);
      expect(await store.listAllSites()).toEqual([]);
      const a = await svc.create("w1", { domain: "a.example.com" }, { maxSites: 5 });
      const b = await svc.create("w2", { domain: "b.example.com" }, { maxSites: 5 });
      const c = await svc.create("w1", { domain: "c.example.com" }, { maxSites: 5 });
      if (!a.ok || !b.ok || !c.ok) throw new Error("create");
      const byId = (x: SiteRef, y: SiteRef) => x.id.localeCompare(y.id);
      expect((await store.listAllSites()).sort(byId)).toEqual(
        [
          { id: a.value.id, workspaceId: "w1" },
          { id: b.value.id, workspaceId: "w2" },
          { id: c.value.id, workspaceId: "w1" },
        ].sort(byId),
      );
      await svc.remove("w1", a.value.id);
      expect((await store.listAllSites()).map((s) => s.id).sort()).toEqual([b.value.id, c.value.id].sort());
    });

    it("starts a new site in the time zone of whoever adds it, and in UTC when that zone is missing or unknown", async () => {
      const store = await makeStore();
      const svc = createSiteService(store);
      const mine = await svc.create("w1", { domain: "ist.example.com", timezone: " Asia/Kolkata " }, { maxSites: 5 });
      const unknown = await svc.create("w1", { domain: "mars.example.com", timezone: "Mars/Olympus" }, { maxSites: 5 });
      const none = await svc.create("w1", { domain: "none.example.com" }, { maxSites: 5 });
      if (!mine.ok || !unknown.ok || !none.ok) throw new Error("create");
      expect(mine.value.timezone).toBe("Asia/Kolkata");
      expect(unknown.value.timezone).toBe("UTC");
      expect(none.value.timezone).toBe("UTC");
    });

    it("switches only the time zone in one step, within the site's own workspace", async () => {
      const store = await makeStore();
      const svc = createSiteService(store);
      const r = await svc.create("w1", { domain: "switch.example.com", name: "Kept" }, { maxSites: 5 });
      if (!r.ok) throw new Error("create");
      expect(await svc.setTimeZone("w1", r.value.id, "Asia/Kolkata")).toEqual({ ok: true, value: true });
      const after = await svc.get("w1", r.value.id);
      expect(after?.timezone).toBe("Asia/Kolkata");
      expect(after?.name).toBe("Kept");
      expect(await svc.setTimeZone("w1", r.value.id, "Mars/Olympus")).toEqual({ ok: false, error: "invalid_timezone" });
      expect(await svc.setTimeZone("w2", r.value.id, "Europe/Berlin")).toEqual({ ok: false, error: "not_found" });
      expect((await svc.get("w1", r.value.id))?.timezone).toBe("Asia/Kolkata");
    });

    it("shows times in UTC until a time zone is set, keeps it when it is not sent, and rejects unknown zones", async () => {
      const store = await makeStore();
      const svc = createSiteService(store);
      const r = await svc.create("w1", { domain: "tz.example.com" }, { maxSites: 5 });
      if (!r.ok) throw new Error("create");
      expect(r.value.timezone).toBe("UTC");
      const form = { name: "x", mode: "private", allowedOrigins: "https://tz.example.com" };
      expect(await svc.update("w1", r.value.id, { ...form, timezone: " Asia/Kolkata " })).toEqual({ ok: true, value: true });
      expect((await svc.get("w1", r.value.id))?.timezone).toBe("Asia/Kolkata");
      expect(await svc.update("w1", r.value.id, form)).toEqual({ ok: true, value: true });
      expect((await svc.get("w1", r.value.id))?.timezone).toBe("Asia/Kolkata");
      expect(await svc.update("w1", r.value.id, { ...form, timezone: "Mars/Olympus" })).toEqual({ ok: false, error: "invalid_timezone" });
      expect((await svc.get("w1", r.value.id))?.timezone).toBe("Asia/Kolkata");
    });

    it("rejects duplicates per workspace and enforces the site limit", async () => {
      const svc = createSiteService(store);
      expect((await svc.create("w1", { domain: "a.com" }, { maxSites: 2 })).ok).toBe(true);
      expect(await svc.create("w1", { domain: "A.com" }, { maxSites: 2 })).toEqual({ ok: false, error: "domain_taken" });
      expect(await svc.create("w1", { domain: "www.a.com" }, { maxSites: 2 })).toEqual({ ok: false, error: "domain_taken" });
      expect((await svc.create("w2", { domain: "a.com" }, { maxSites: 2 })).ok).toBe(true); // other workspace is fine
      expect((await svc.create("w1", { domain: "b.com" }, { maxSites: 2 })).ok).toBe(true);
      expect(await svc.create("w1", { domain: "c.com" }, { maxSites: 2 })).toEqual({ ok: false, error: "site_limit" });
      expect(await svc.create("w3", { domain: "d.com" }, { maxSites: 0 })).toEqual({ ok: false, error: "site_limit" });
    });

    it("validates input", async () => {
      const svc = createSiteService(store);
      expect(await svc.create("w1", { domain: "nope" }, { maxSites: 5 })).toEqual({ ok: false, error: "invalid_domain" });
      expect(await svc.create("w1", { domain: "a.com", mode: "spy" }, { maxSites: 5 })).toEqual({ ok: false, error: "invalid_mode" });
    });
  });
}

serviceTests("memory site store", async () => createMemorySiteStore());

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema so it can run in parallel with the auth package's tests on the same database.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres site store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS sites_test CASCADE; CREATE SCHEMA sites_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=sites_test" });
    await pool.query(sql("001_auth.sql"));
    await pool.query(sql("002_sites.sql"));
    await pool.query(sql("009_site_timezone.sql"));
  });
  afterAll(async () => {
    await pool?.end();
  });

  serviceTests("service on postgres", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one'), ('w2', 'two'), ('w3', 'three')");
    return createPostgresSiteStore(pool);
  });

  it("does not exceed the limit under concurrent creates", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    const svc = createSiteService(createPostgresSiteStore(pool));
    const results = await Promise.all(Array.from({ length: 8 }, (_, i) => svc.create("w1", { domain: `s${i}.com` }, { maxSites: 3 })));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect((await svc.list("w1")).length).toBe(3);
  });

  it("keeps one revenue key per site, hashed, and drops it with the site", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    const sites = createPostgresSiteStore(pool);
    const svc = createSiteService(sites);
    const made = await svc.create("w1", { domain: "shop.example.com", mode: "product" }, { maxSites: 2 });
    if (!made.ok) throw new Error("setup");
    await pool.query(sql("007_revenue_keys.sql"));
    const keys = createRevenueKeyService(sites, createPostgresRevenueKeyStore(pool));
    const first = await keys.rotate("w1", made.value.id);
    const second = await keys.rotate("w1", made.value.id);
    if (!first.ok || !second.ok) throw new Error("rotate");
    const store = createPostgresRevenueKeyStore(pool);
    expect(await store.getSiteByHash(hashRevenueKey(first.value.key))).toBeNull();
    expect(await store.getSiteByHash(hashRevenueKey(second.value.key))).toMatchObject({ id: made.value.id, mode: "product" });
    const raw = await pool.query("SELECT key_hash, display_prefix FROM site_revenue_keys");
    expect(raw.rows).toHaveLength(1);
    expect(JSON.stringify(raw.rows)).not.toContain(second.value.key);
    expect(await keys.status("w1", made.value.id)).toMatchObject({ ok: true, value: { prefix: second.value.prefix } });
    await svc.remove("w1", made.value.id);
    expect((await pool.query("SELECT 1 FROM site_revenue_keys")).rows).toHaveLength(0);
  });

  it("keeps one crawler key per site, hashed, and drops it with the site", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    const sites = createPostgresSiteStore(pool);
    const svc = createSiteService(sites);
    const made = await svc.create("w1", { domain: "example.com" }, { maxSites: 2 });
    if (!made.ok) throw new Error("setup");
    await pool.query(sql("013_crawler_keys.sql"));
    const keys = createCrawlerKeyService(sites, createPostgresCrawlerKeyStore(pool));
    await keys.rotate("w1", made.value.id);
    const second = await keys.rotate("w1", made.value.id);
    if (!second.ok) throw new Error("rotate");
    const raw = await pool.query("SELECT key_hash, display_prefix FROM site_crawler_keys");
    expect(raw.rows).toHaveLength(1);
    expect(raw.rows[0].key_hash).toBe(hashRevenueKey(second.value.key));
    expect(JSON.stringify(raw.rows)).not.toContain(second.value.key);
    expect(await keys.status("w1", made.value.id)).toMatchObject({ ok: true, value: { prefix: second.value.prefix } });
    await svc.remove("w1", made.value.id);
    expect((await pool.query("SELECT 1 FROM site_crawler_keys")).rows).toHaveLength(0);
  });

  it("keeps one sealed webhook secret per site and provider, and drops it with the site", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    const sites = createPostgresSiteStore(pool);
    const svc = createSiteService(sites);
    const made = await svc.create("w1", { domain: "pay.example.com", mode: "product" }, { maxSites: 2 });
    if (!made.ok) throw new Error("setup");
    await pool.query(sql("014_revenue_webhooks.sql"));
    const box = createSecretBox(randomBytes(32));
    const store = createPostgresRevenueWebhookStore(pool);
    const webhooks = createRevenueWebhookService(sites, store, box);
    const secret = "whsec_" + randomBytes(24).toString("base64");
    const first = await webhooks.createEndpoint("w1", made.value.id, "dodo");
    const again = await webhooks.createEndpoint("w1", made.value.id, "dodo");
    if (!first.ok || !again.ok) throw new Error("create");
    expect(again.value.webhookId).toBe(first.value.webhookId);
    expect(await createRevenueWebhookLookup(store, box)(first.value.webhookId)).toBeNull();
    expect(await webhooks.saveSecret("w1", made.value.id, "dodo", secret)).toMatchObject({ ok: true, value: { hasSecret: true } });
    expect(await createRevenueWebhookLookup(store, box)(first.value.webhookId)).toEqual({ site: { id: made.value.id, mode: "product" }, provider: "dodo", signingSecret: secret });
    await pool.query(sql("015_stripe_webhooks.sql"));
    const stripeSecret = "whsec_" + randomBytes(24).toString("hex");
    const stripe = await webhooks.createEndpoint("w1", made.value.id, "stripe");
    if (!stripe.ok) throw new Error("create stripe");
    expect(stripe.value.webhookId).not.toBe(first.value.webhookId);
    expect(await webhooks.saveSecret("w1", made.value.id, "stripe", stripeSecret)).toMatchObject({ ok: true });
    expect(await createRevenueWebhookLookup(store, box)(stripe.value.webhookId)).toMatchObject({ provider: "stripe", signingSecret: stripeSecret });
    await pool.query(sql("016_polar_webhooks.sql"));
    expect(await webhooks.createEndpoint("w1", made.value.id, "polar")).toMatchObject({ ok: true, value: { provider: "polar", hasSecret: false } });
    await expect(pool.query("INSERT INTO site_revenue_webhooks (site_id, provider, webhook_id) VALUES ($1, 'paypal', 'lb_wh_x')", [made.value.id])).rejects.toThrow();
    const raw = await pool.query("SELECT * FROM site_revenue_webhooks");
    expect(raw.rows).toHaveLength(3);
    for (const s of [secret, stripeSecret]) expect(JSON.stringify(raw.rows)).not.toContain(s.slice(6));
    await svc.remove("w1", made.value.id);
    expect((await pool.query("SELECT 1 FROM site_revenue_webhooks")).rows).toHaveLength(0);
  });

  it("keeps one share link per site, replaces it, and drops it with the site", async () => {
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    const sites = createPostgresSiteStore(pool);
    const svc = createSiteService(sites);
    const made = await svc.create("w1", { domain: "shared.example.com" }, { maxSites: 2 });
    if (!made.ok) throw new Error("setup");
    await pool.query(sql("010_share_links.sql"));
    await pool.query(sql("033_share_options.sql"));
    await pool.query(sql("033_share_options.sql")); // runs twice without error
    let n = 0;
    const share = createShareLinkService(sites, createPostgresShareLinkStore(pool), () => `lb_share_token${++n}`.padEnd(41, "x"));
    const first = await share.enable("w1", made.value.id);
    const again = await share.enable("w1", made.value.id);
    if (!first.ok || !again.ok) throw new Error("enable");
    expect(again.value.token).toBe(first.value.token);
    expect((await share.resolve(first.value.token))?.id).toBe(made.value.id);
    const next = await share.regenerate("w1", made.value.id);
    if (!next.ok) throw new Error("regenerate");
    expect(await share.resolve(first.value.token)).toBeNull();
    expect(next.value).toMatchObject({ cards: ["chart", "pages", "sources", "devices", "countries", "events", "active_times"], passwordHash: null, embed: false });
    const set = await share.configure("w1", made.value.id, { cards: ["sources", "chart", "nope"], embed: true });
    expect(set).toMatchObject({ ok: true, value: { cards: ["chart", "sources"], embed: true } });
    const locked = await share.configure("w1", made.value.id, { passwordHash: "scrypt:x" });
    expect(locked).toMatchObject({ ok: true, value: { passwordHash: "scrypt:x", embed: false } });
    const renewed = await share.regenerate("w1", made.value.id);
    expect(renewed).toMatchObject({ ok: true, value: { cards: ["chart", "sources"], passwordHash: "scrypt:x" } });
    if (!renewed.ok) throw new Error("regenerate");
    expect((await share.open(renewed.value.token))?.link.cards).toEqual(["chart", "sources"]);
    await expect(pool.query("UPDATE site_share_links SET embed = true")).rejects.toThrow();
    await expect(pool.query("UPDATE site_share_links SET cards = '{}'")).rejects.toThrow();
    expect((await pool.query("SELECT 1 FROM site_share_links")).rows).toHaveLength(1);
    await svc.remove("w1", made.value.id);
    expect((await pool.query("SELECT 1 FROM site_share_links")).rows).toHaveLength(0);
  });

  it("deletes sites with their workspace", async () => {
    const svc = createSiteService(createPostgresSiteStore(pool));
    await pool.query("TRUNCATE sites, workspaces CASCADE");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w9', 'nine')");
    await svc.create("w9", { domain: "z.com" }, { maxSites: 1 });
    await pool.query("DELETE FROM workspaces WHERE id = 'w9'");
    expect(await svc.list("w9")).toEqual([]);
  });
});

describe("isTimeZone", () => {
  it("accepts IANA names and rejects the rest", () => {
    for (const ok of ["UTC", "Asia/Kolkata", "America/Los_Angeles"]) expect(isTimeZone(ok)).toBe(true);
    for (const bad of ["", "Mars/Olympus", "GMT+5:30 please", "x".repeat(65)]) expect(isTimeZone(bad)).toBe(false);
  });
});
