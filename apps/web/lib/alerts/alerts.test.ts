import { createHmac, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createMemoryMailer } from "@logbeam/mailer";
import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { createSecretBox } from "@logbeam/sites";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createAlertsApi } from "./api";
import { createAlert } from "./create";
import { createAlertDelivery, signature, why, type DeliveryDeps } from "./deliver";
import { explainChange } from "../insights/explain";
import { createAlertEngine, explainSpans, type AlertEvent } from "./engine";
import { createMemoryAlertStore } from "./memory-store";
import { createPostgresAlertStore } from "./postgres-store";
import { DROP_COOLDOWN_MS, SPIKE_COOLDOWN_MS, type AlertStore, type NewAlert, type TrafficAlert } from "./types";
import { parseAlertInput, safeUrl } from "./validate";
import { alertFormError, alertRule, toAlertRow } from "./view";

const box = createSecretBox(randomBytes(32));
const now = new Date("2026-12-08T12:00:00Z");
const HOUR = 3_600_000;
const SITE = { id: "s1", domain: "example.com", workspaceId: "w1" };
const hn = explainChange({
  current: 1234,
  previous: 200,
  breakdowns: { source: { current: [{ key: "news.ycombinator.com", visitors: 1034, pageviews: 0 }, { key: "", visitors: 200, pageviews: 0 }], previous: [{ key: "", visitors: 200, pageviews: 0 }] } },
});
const email: NewAlert = { kind: "spike", threshold: 100, channel: "email", targetSealed: null, targetHint: "", secretSealed: null };

describe("parseAlertInput", () => {
  it("accepts the three channels and normalizes the URL", () => {
    expect(parseAlertInput({ kind: "spike", threshold: 50, channel: "email" })).toEqual({ ok: true, value: { kind: "spike", threshold: 50, channel: "email", target: "" } });
    expect(parseAlertInput({ kind: "drop", threshold: 10, channel: "slack", target: "https://hooks.slack.com/services/T0/B0/x" })).toMatchObject({ ok: true });
    expect(parseAlertInput({ kind: "spike", threshold: 1, channel: "webhook", target: "https://Hooks.Example.com/a" })).toMatchObject({ ok: true, value: { target: "https://hooks.example.com/a" } });
  });

  it("explains what is wrong", () => {
    const err = (b: Record<string, unknown>) => {
      const r = parseAlertInput(b);
      return r.ok ? null : r.error;
    };
    expect(err({ kind: "surge", threshold: 1, channel: "email" })).toMatch(/kind/);
    expect(err({ kind: "spike", threshold: 0, channel: "email" })).toMatch(/threshold/);
    expect(err({ kind: "spike", threshold: 1.5, channel: "email" })).toMatch(/threshold/);
    expect(err({ kind: "spike", threshold: 1, channel: "sms" })).toMatch(/channel/);
    expect(err({ kind: "spike", threshold: 1, channel: "email", target: "a@b.co" })).toMatch(/owners and admins/);
    expect(err({ kind: "spike", threshold: 1, channel: "slack", target: "https://example.com/services/x" })).toMatch(/hooks.slack.com/);
    expect(err({ kind: "spike", threshold: 1, channel: "webhook" })).toMatch(/target/);
  });
});

describe("safeUrl", () => {
  it("allows public https URLs only", () => {
    expect(safeUrl("https://hooks.example.com/x?y=1")?.hostname).toBe("hooks.example.com");
    expect(safeUrl("https://203.0.113.9/hook")).not.toBeNull();
    for (const bad of [
      "http://hooks.example.com/x",
      "https://user:pw@hooks.example.com/",
      "https://hooks.example.com:8443/",
      "https://localhost/x",
      "https://localhost./x",
      "https://db.internal./x",
      "https://intranet/x",
      "https://db.internal/x",
      "https://printer.local/x",
      "https://127.0.0.1/",
      "https://10.1.2.3/",
      "https://172.20.0.1/",
      "https://192.168.1.1/",
      "https://169.254.169.254/latest/meta-data",
      "https://100.64.0.1/",
      "https://[::1]/",
      "https://[fd00::1]/",
      "https://[fe80::1]/",
      "https://[::ffff:127.0.0.1]/",
      "not a url",
    ]) {
      expect(safeUrl(bad), bad).toBeNull();
    }
  });
});

function engineSetup(counts: (start: Date, end: Date) => number, store: AlertStore = createMemoryAlertStore()) {
  const delivered: AlertEvent[] = [];
  let failNext = false;
  let at = now;
  const engine = createAlertEngine({
    store,
    visitors: async (_site, start, end) => counts(start, end),
    site: async (id) => (id === "s1" ? SITE : null),
    deliver: async (e) => {
      if (failNext) {
        failNext = false;
        throw new Error("down");
      }
      delivered.push(e);
    },
    now: () => at,
    onError: () => {},
  });
  return { engine, store, delivered, fail: () => (failNext = true), setNow: (d: Date) => (at = d) };
}

describe("alert engine", () => {
  it("fires a spike at the threshold, then waits out the cooldown", async () => {
    const t = engineSetup(() => 100);
    await t.store.add("s1", email);
    expect(await t.engine.run()).toEqual({ checked: 1, fired: 1, failed: 0 });
    expect(t.delivered[0]).toMatchObject({ visitors: 100, windowMinutes: 60, site: SITE, previousVisitors: null });
    expect(await t.engine.run()).toEqual({ checked: 0, fired: 0, failed: 0 });
    t.setNow(new Date(now.getTime() + SPIKE_COOLDOWN_MS));
    expect((await t.engine.run()).fired).toBe(1);
  });

  it("counts the last hour for a spike, as often as the hourly job checks", async () => {
    const windows: number[] = [];
    const t = engineSetup((s, e) => (windows.push(e.getTime() - s.getTime()), 99));
    await t.store.add("s1", email);
    expect((await t.engine.run()).fired).toBe(0);
    expect(windows).toEqual([60 * 60_000]);
  });

  it("fires a drop only when the day before reached the threshold", async () => {
    const day = 24 * HOUR;
    let before = 40;
    const t = engineSetup((s) => (s.getTime() === now.getTime() - day ? 5 : before));
    await t.store.add("s1", { ...email, kind: "drop", threshold: 20 });
    before = 10; // a quiet site: never "dropped"
    expect((await t.engine.run()).fired).toBe(0);
    before = 40;
    expect((await t.engine.run()).fired).toBe(1);
    expect(t.delivered[0]).toMatchObject({ visitors: 5, previousVisitors: 40, windowMinutes: 1440 });
    t.setNow(new Date(now.getTime() + DROP_COOLDOWN_MS - 1));
    expect((await t.engine.run()).checked).toBe(0);
  });

  it("undoes the claim when sending fails, so the next run retries", async () => {
    const t = engineSetup(() => 500);
    await t.store.add("s1", email);
    t.fail();
    expect(await t.engine.run()).toEqual({ checked: 1, fired: 0, failed: 1 });
    expect((await t.store.list("s1"))[0]!.lastFiredAt).toBeNull();
    expect((await t.engine.run()).fired).toBe(1);
  });

  it("never sends twice when two runs overlap", async () => {
    const store = createMemoryAlertStore();
    await store.add("s1", email);
    const a = engineSetup(() => 500, store);
    const b = engineSetup(() => 500, store);
    await Promise.all([a.engine.run(), b.engine.run()]);
    expect(a.delivered.length + b.delivered.length).toBe(1);
  });

  it("skips alerts of sites that are gone", async () => {
    const t = engineSetup(() => 500);
    await t.store.add("gone", email);
    expect(await t.engine.run()).toEqual({ checked: 1, fired: 0, failed: 0 });
  });

  it("compares a spike with the same window a day earlier and a drop with the day before", () => {
    const spike = explainSpans("spike", 30, now);
    expect(spike.current).toEqual({ start: new Date(now.getTime() - 30 * 60_000), end: now });
    expect(spike.previous).toEqual({ start: new Date(now.getTime() - 30 * 60_000 - 24 * HOUR), end: new Date(now.getTime() - 24 * HOUR) });
    const drop = explainSpans("drop", 24 * 60, now);
    expect(drop.previous).toEqual({ start: new Date(now.getTime() - 48 * HOUR), end: new Date(now.getTime() - 24 * HOUR) });
  });

  it("attaches the explanation, and still sends when it cannot be worked out", async () => {
    const store = createMemoryAlertStore();
    await store.add("s1", email);
    const delivered: AlertEvent[] = [];
    const base = { store, visitors: async () => 500, site: async () => SITE, deliver: async (e: AlertEvent) => void delivered.push(e), now: () => now, onError: () => {} };
    const spans: unknown[] = [];
    await createAlertEngine({ ...base, explain: async (_s, c, p) => (spans.push([c, p]), hn) }).run();
    expect(delivered[0]!.explanation).toBe(hn);
    expect(spans).toEqual([[explainSpans("spike", 60, now).current, explainSpans("spike", 60, now).previous]]);

    const again = createMemoryAlertStore();
    await again.add("s1", email);
    const r = await createAlertEngine({ ...base, store: again, explain: async () => Promise.reject(new Error("clickhouse down")) }).run();
    expect(r).toEqual({ checked: 1, fired: 1, failed: 0 });
    expect(delivered[1]!.explanation).toBeNull();
  });
});

describe("alert delivery", () => {
  const alert = (a: Partial<TrafficAlert>): TrafficAlert => ({ id: "a1", siteId: "s1", ...email, createdAt: now, lastFiredAt: null, ...a });
  const event = (a: Partial<TrafficAlert>, explanation: AlertEvent["explanation"] = null): AlertEvent => ({ alert: alert(a), site: SITE, visitors: 1234, previousVisitors: null, windowMinutes: 30, at: now, explanation });
  function setup(over: Partial<DeliveryDeps> = {}) {
    const mailer = createMemoryMailer();
    const calls: { url: string; init: RequestInit }[] = [];
    const status = { code: 200 };
    const deliver = createAlertDelivery({
      mailer,
      recipients: async () => ["owner@example.com", "admin@example.com"],
      box,
      baseUrl: () => "https://app.logbeam.io",
      fetch: (async (url: string, init: RequestInit) => (calls.push({ url, init }), new Response(null, { status: status.code }))) as unknown as typeof fetch,
      ...over,
    });
    return { mailer, calls, deliver, status };
  }

  it("emails every owner and admin with a link to the live view", async () => {
    const { mailer, deliver } = setup();
    await deliver(event({}));
    expect(mailer.outbox.map((m) => m.to)).toEqual(["owner@example.com", "admin@example.com"]);
    expect(mailer.outbox[0]).toMatchObject({ subject: "Traffic spike on example.com", category: "traffic_alert" });
    expect(mailer.outbox[0]!.text).toContain("1,234 visitors in the last 30 minutes");
    expect(mailer.outbox[0]!.text).toContain("https://app.logbeam.io/dashboard/s1/realtime");
  });

  it("says an hour's window in words", async () => {
    const { mailer, deliver } = setup();
    await deliver({ ...event({}), windowMinutes: 60 });
    expect(mailer.outbox[0]!.text).toContain("1,234 visitors in the last hour");
  });

  it("also emails the site's confirmed extra addresses, each with a link that stops them", async () => {
    const { mailer, deliver } = setup({ extras: async (siteId) => (siteId === "s1" ? [{ email: "dev@agency.com", stopToken: "stop_1" }, { email: "owner@example.com", stopToken: "stop_2" }] : []) });
    await deliver(event({}));
    expect(mailer.outbox.map((m) => m.to)).toEqual(["owner@example.com", "admin@example.com", "dev@agency.com"]);
    const [owner, , extra] = mailer.outbox;
    expect(owner!.unsubscribeUrl).toBeUndefined();
    expect(owner!.text).not.toContain("Stop alerts");
    expect(extra!.unsubscribeUrl).toBe("https://app.logbeam.io/api/alert-emails/stop?token=stop_1");
    expect(extra!.text).toContain("Stop alerts about example.com: https://app.logbeam.io/alert-emails/stop?token=stop_1");
    expect(extra!.text).toContain("You get this because you confirmed alert emails for example.com.");
    expect(extra!.idempotencyKey).toContain("dev@agency.com");
  });

  it("says why in every channel when it knows", async () => {
    expect(why(event({}, hn))).toBe("Why: most of the rise came from news.ycombinator.com, a new source.");
    expect(why(event({}))).toBeNull();
    const { mailer, calls, deliver } = setup();
    await deliver(event({}, hn));
    expect(mailer.outbox[0]!.text).toContain("Why: most of the rise came from news.ycombinator.com");
    await deliver(event({ channel: "slack", targetSealed: box.seal("https://hooks.slack.com/services/T/B/x") }, hn));
    expect(JSON.parse(String(calls[0]!.init.body)).text).toContain("Why: most of the rise came from news.ycombinator.com");
    await deliver(event({ channel: "webhook", targetSealed: box.seal("https://hooks.example.com/in"), secretSealed: box.seal("whsec_test") }, hn));
    expect(JSON.parse(String(calls[1]!.init.body)).explanation).toEqual({
      text: "Why: most of the rise came from news.ycombinator.com, a new source.",
      compared_visitors: 200,
      drivers: [{ dimension: "source", value: "news.ycombinator.com", visitors: 1034, previous_visitors: 0, change: 1034, new: true }],
      landing_page: null,
    });
  });

  it("posts to Slack with the sealed URL", async () => {
    const { calls, deliver } = setup();
    await deliver(event({ channel: "slack", targetSealed: box.seal("https://hooks.slack.com/services/T/B/x"), targetHint: "hooks.slack.com" }));
    expect(calls[0]!.url).toBe("https://hooks.slack.com/services/T/B/x");
    expect(JSON.parse(String(calls[0]!.init.body)).text).toContain("Traffic spike on example.com");
    expect(calls[0]!.init.redirect).toBe("manual");
  });

  it("refuses to post to a name that resolves to a private address", async () => {
    const resolve = async (host: string) => (host === "hooks.example.com" ? ["10.0.0.5"] : ["203.0.113.9"]);
    const { deliver, calls } = setup({ resolve });
    await expect(deliver(event({ channel: "webhook", targetSealed: box.seal("https://hooks.example.com/in"), secretSealed: box.seal("whsec_test") }))).rejects.toThrow(/public address/);
    expect(calls).toHaveLength(0);
    const ok = setup({ resolve: async () => ["203.0.113.9"] });
    await ok.deliver(event({ channel: "webhook", targetSealed: box.seal("https://hooks.example.com/in"), secretSealed: box.seal("whsec_test") }));
    expect(ok.calls).toHaveLength(1);
  });

  it("signs webhook bodies with the alert's secret", async () => {
    const { calls, deliver } = setup();
    await deliver(event({ channel: "webhook", kind: "drop", targetSealed: box.seal("https://hooks.example.com/in"), secretSealed: box.seal("whsec_test") }));
    const { init } = calls[0]!;
    const body = String(init.body);
    const headers = init.headers as Record<string, string>;
    expect(JSON.parse(body)).toMatchObject({ type: "traffic.drop", site: { id: "s1", domain: "example.com" }, visitors: 1234, threshold: 100 });
    expect(headers["x-logbeam-event"]).toBe("traffic.drop");
    const t = Math.floor(now.getTime() / 1000);
    expect(headers["x-logbeam-signature"]).toBe(`t=${t},v1=${createHmac("sha256", "whsec_test").update(`${t}.${body}`).digest("hex")}`);
    expect(signature("whsec_test", body, now)).toBe(headers["x-logbeam-signature"]);
  });

  it("fails on a non-2xx answer, a redirect, a missing key or a wrong key", async () => {
    const slack = { channel: "slack" as const, targetSealed: box.seal("https://hooks.slack.com/services/T/B/x") };
    const s = setup();
    s.status.code = 500;
    await expect(s.deliver(event(slack))).rejects.toThrow(/500/);
    s.status.code = 302;
    await expect(s.deliver(event(slack))).rejects.toThrow(/302/);
    await expect(setup({ box: null }).deliver(event(slack))).rejects.toThrow(/LOGBEAM_SECRETS_KEY/);
    await expect(setup({ box: createSecretBox(randomBytes(32)) }).deliver(event(slack))).rejects.toThrow(/cannot be opened/);
    await expect(setup({ recipients: async () => [] }).deliver(event({}))).rejects.toThrow(/no owner or admin/);
  });
});

describe("/api/v1/alerts", () => {
  const TOKENS: Record<string, Principal> = {
    write: { tokenId: "t1", workspaceId: "w1", siteIds: ["s1"], scopes: ["analytics:read", "analytics:write"] },
    read: { tokenId: "t2", workspaceId: "w1", siteIds: ["s1"], scopes: ["analytics:read"] },
  };
  function setup(withBox = true, store = createMemoryAlertStore(2)) {
    const api = createAlertsApi({ auth: { verify: async (s) => TOKENS[s] ?? null }, store, box: withBox ? box : null, limiter: createMemoryRateLimiter(60), logger: { error: vi.fn() } });
    const call = async (method: string, token: string, body?: unknown, query = "") => {
      const res = await api(new Request(`https://app.logbeam.io/api/v1/alerts${query}`, { method, headers: { authorization: `Bearer ${token}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }));
      return { status: res.status, body: (await res.json()) as Record<string, any> };
    };
    return { call, store };
  }

  it("adds a webhook alert, answers its secret once and never shows the URL", async () => {
    const { call, store } = setup();
    const res = await call("POST", "write", { kind: "spike", threshold: 500, channel: "webhook", target: "https://hooks.example.com/secret-path" });
    expect(res.status).toBe(201);
    expect(res.body.signing_secret).toMatch(/^whsec_/);
    expect(res.body.alert).toMatchObject({ kind: "spike", threshold: 500, channel: "webhook", target: "hooks.example.com", last_fired_at: null });
    const list = await call("GET", "read");
    expect(JSON.stringify(list.body)).not.toContain("secret-path");
    expect(JSON.stringify(list.body)).not.toContain("whsec_");
    const [saved] = await store.list("s1");
    expect(box.open(saved!.targetSealed!)).toBe("https://hooks.example.com/secret-path");
    expect(box.open(saved!.secretSealed!)).toBe(res.body.signing_secret);
  });

  it("adds email alerts without the secrets key, but not Slack ones", async () => {
    const { call } = setup(false);
    expect((await call("POST", "write", { kind: "drop", threshold: 10, channel: "email" })).status).toBe(201);
    const slack = await call("POST", "write", { kind: "drop", threshold: 10, channel: "slack", target: "https://hooks.slack.com/services/T/B/x" });
    expect(slack.status).toBe(400);
    expect(slack.body.error).toMatch(/LOGBEAM_SECRETS_KEY/);
  });

  it("checks input, limits, token levels and never deletes", async () => {
    const { call } = setup();
    expect((await call("POST", "write", { kind: "spike", threshold: 1, channel: "webhook", target: "https://10.0.0.1/x" })).status).toBe(400);
    expect((await call("POST", "read", { kind: "spike", threshold: 1, channel: "email" })).status).toBe(403);
    expect((await call("POST", "write", { kind: "spike", threshold: 1, channel: "email", site_id: "s2" })).status).toBe(404);
    expect((await call("POST", "write", { kind: "spike", threshold: 1, channel: "email" })).status).toBe(201);
    expect((await call("POST", "write", { kind: "spike", threshold: 2, channel: "email" })).status).toBe(201);
    expect((await call("POST", "write", { kind: "spike", threshold: 3, channel: "email" })).status).toBe(409);
    expect((await call("DELETE", "write")).status).toBe(405);
    expect((await call("GET", "nope")).status).toBe(401);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres alert store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS alerts_test CASCADE; CREATE SCHEMA alerts_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=alerts_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "030_traffic_alerts.sql"]) await pool.query(sql(f));
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'one.com', 'one', 'k1', '{}')");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("adds under the limit, lists, claims with compare-and-set and drops alerts with the site", async () => {
    const store = createPostgresAlertStore(pool, 2);
    const a = await store.add("s1", email);
    const b = await store.add("s1", { ...email, kind: "drop", channel: "webhook", targetSealed: "sealed-url", targetHint: "h.example.com", secretSealed: "sealed-secret" });
    expect(a.ok && b.ok).toBe(true);
    expect(await store.add("s1", email)).toEqual({ ok: false, error: "limit" });
    const list = await store.list("s1");
    expect(list.map((x) => x.kind)).toEqual(["spike", "drop"]);
    expect(list[1]).toMatchObject({ channel: "webhook", targetHint: "h.example.com", secretSealed: "sealed-secret", lastFiredAt: null });
    const id = list[0]!.id;
    expect(await store.markFired(id, now, null)).toBe(true);
    expect(await store.markFired(id, new Date(now.getTime() + 1), null)).toBe(false);
    expect((await store.listAll()).find((x) => x.id === id)!.lastFiredAt).toEqual(now);
    expect(await store.markFired(id, null, now)).toBe(true);
    await expect(pool.query("INSERT INTO site_alerts (id, site_id, kind, threshold, channel) VALUES ('x', 's1', 'spike', 1, 'slack')")).rejects.toThrow();
    expect(await store.remove("other-site", id)).toBe(false);
    expect(await store.remove("s1", id)).toBe(true);
    expect(await store.remove("s1", id)).toBe(false);
    expect((await store.list("s1")).map((x) => x.kind)).toEqual(["drop"]);
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.listAll()).toEqual([]);
  });
});

describe("memory alert store remove", () => {
  it("removes only an alert of the given site", async () => {
    const store = createMemoryAlertStore();
    const added = await store.add("s1", { kind: "spike", threshold: 5, channel: "email", targetSealed: null, targetHint: "", secretSealed: null });
    if (!added.ok) throw new Error("add failed");
    expect(await store.remove("s2", added.alert.id)).toBe(false);
    expect(await store.remove("s1", added.alert.id)).toBe(true);
    expect(await store.list("s1")).toEqual([]);
  });
});

describe("createAlert", () => {
  const input = { kind: "drop" as const, threshold: 10, channel: "webhook" as const, target: "https://hooks.example.com/logbeam" };
  it("seals the URL, keeps its host and makes a signing secret for webhooks", async () => {
    const box = createSecretBox(randomBytes(32));
    const store = createMemoryAlertStore();
    const r = await createAlert(store, box, "s1", input);
    if (!r.ok) throw new Error(r.error);
    expect(r.signingSecret).toMatch(/^whsec_/);
    expect(r.alert.targetHint).toBe("hooks.example.com");
    expect(box.open(r.alert.targetSealed!)).toBe(input.target);
    expect(box.open(r.alert.secretSealed!)).toBe(r.signingSecret);
  });
  it("refuses URL channels without a secrets key, and says when the site is full", async () => {
    expect(await createAlert(createMemoryAlertStore(), null, "s1", input)).toMatchObject({ ok: false, reason: "no_secrets_key" });
    const full = createMemoryAlertStore(0);
    expect(await createAlert(full, null, "s1", { ...input, channel: "email", target: "" })).toMatchObject({ ok: false, reason: "limit" });
  });
});

describe("alert settings view", () => {
  it("describes rules and destinations without the URL", () => {
    expect(alertRule("spike", 1500)).toBe("1,500 or more visitors within an hour");
    expect(alertRule("drop", 20)).toMatch(/^Fewer than 20 visitors in 24 hours/);
    const row = toAlertRow({ id: "a", siteId: "s1", kind: "spike", threshold: 5, channel: "slack", targetSealed: "sealed", targetHint: "hooks.slack.com", secretSealed: null, createdAt: now, lastFiredAt: now });
    expect(row).toEqual({ id: "a", kind: "spike", channel: "slack", rule: "5 or more visitors within an hour", destination: "Slack · hooks.slack.com", lastFiredAt: now.toISOString() });
    expect(JSON.stringify(row)).not.toContain("sealed");
    const mail = { id: "b", siteId: "s1", kind: "spike" as const, threshold: 5, channel: "email" as const, targetSealed: null, targetHint: "", secretSealed: null, createdAt: now, lastFiredAt: null };
    expect(toAlertRow(mail).destination).toBe("Email to the workspace's owners and admins");
    expect(toAlertRow(mail, 2).destination).toBe("Email to owners, admins and 2 more");
  });
  it("turns API messages into form messages", () => {
    const err = (body: Record<string, unknown>) => {
      const r = parseAlertInput(body);
      return r.ok ? "" : alertFormError(r.error);
    };
    expect(err({ kind: "spike", threshold: 0, channel: "email" })).toBe("Enter a whole number of visitors, 1 or more.");
    expect(err({ kind: "spike", threshold: 5, channel: "slack", target: "https://example.com/x" })).toMatch(/^Paste a Slack incoming webhook URL/);
    expect(err({ kind: "spike", threshold: 5, channel: "webhook", target: "http://example.com/x" })).toBe("Paste a public https:// address.");
  });
});
