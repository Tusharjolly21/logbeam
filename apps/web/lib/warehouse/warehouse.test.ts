import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createMemoryRateLimiter, type Principal } from "@logbeam/mcp";
import { createSecretBox } from "@logbeam/sites";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createWarehouseApi } from "./api";
import { checkKey, dayKey, objectUrl, parseDestination } from "./destination";
import { createWarehouseEngine, daysDue } from "./engine";
import { createMemoryWarehouseStore } from "./memory-store";
import { createPostgresWarehouseStore } from "./postgres-store";
import { setUpExport } from "./setup";
import { checkSql, dayBounds, dayExportSql, literal } from "./sql";
import type { Destination } from "./types";
import { cleanError, type FileWriter } from "./writer";
import { exportFormError, exportStatus, toExportView } from "./view";

const KEY_ID = "AKIAIOSFODNN7EXAMPLE";
const SECRET = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
const ACCOUNT = "0123456789abcdef0123456789abcdef";
const r2: Destination = { provider: "r2", location: ACCOUNT, bucket: "analytics", prefix: "logbeam", format: "parquet", accessKeyId: KEY_ID };
const body = (over: Record<string, unknown> = {}) => ({ provider: "r2", account_id: ACCOUNT, bucket: "analytics", prefix: "/logbeam/", access_key_id: KEY_ID, secret_access_key: SECRET, ...over });

describe("destinations", () => {
  it("accepts R2, S3 and GCS and builds only their addresses", () => {
    const parsed = parseDestination(body());
    expect(parsed).toEqual({ ok: true, value: { ...r2, secretAccessKey: SECRET } });
    expect(objectUrl(r2, "a/b")).toBe(`https://${ACCOUNT}.r2.cloudflarestorage.com/analytics/a/b`);
    expect(objectUrl({ provider: "s3", location: "eu-central-1", bucket: "lake" }, "k")).toBe("https://lake.s3.eu-central-1.amazonaws.com/k");
    expect(objectUrl({ provider: "gcs", location: "", bucket: "lake" }, "k")).toBe("https://storage.googleapis.com/lake/k");
    expect(parseDestination(body({ provider: "s3", region: "us-gov-west-1", account_id: undefined, format: "jsonl" }))).toMatchObject({ ok: true, value: { location: "us-gov-west-1", format: "jsonl" } });
    expect(parseDestination(body({ provider: "gcs", prefix: "" }))).toMatchObject({ ok: true, value: { location: "", prefix: "" } });
  });

  it("refuses anything that could reach another server or break out of a string", () => {
    for (const bad of [
      { provider: "http" },
      { account_id: "evil.com/x" },
      { provider: "s3", region: "localhost" },
      { bucket: "my.bucket" },
      { bucket: "Bad" },
      { bucket: "a--b" },
      { prefix: "../etc" },
      { prefix: "a/../b" },
      { prefix: "it's" },
      { format: "csv" },
      { access_key_id: "short" },
      { secret_access_key: "has'quote and spaces here" },
    ]) expect(parseDestination(body(bad)).ok, JSON.stringify(bad)).toBe(false);
  });

  it("lays files out by site and day", () => {
    expect(dayKey(r2, "site_1", "2026-12-07")).toBe("logbeam/site=site_1/date=2026-12-07/events.parquet");
    expect(dayKey({ prefix: "", format: "jsonl" }, "s1", "2026-12-07")).toBe("site=s1/date=2026-12-07/events.jsonl.gz");
    expect(checkKey({ prefix: "" })).toBe("_logbeam/check.jsonl");
    expect(() => dayKey(r2, "s/../x", "2026-12-07")).toThrow();
  });
});

describe("export SQL", () => {
  it("writes one deduplicated UTC day with the site and day bound as parameters", () => {
    const sql = dayExportSql(r2, SECRET, "s1", "2026-12-07");
    expect(sql).toContain(`INSERT INTO FUNCTION s3('https://${ACCOUNT}.r2.cloudflarestorage.com/analytics/logbeam/site=s1/date=2026-12-07/events.parquet', '${KEY_ID}', '${SECRET}', 'Parquet')`);
    expect(sql).toContain("WHERE site_id = {site:String} AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}");
    expect(sql).toContain("LIMIT 1 BY event_id");
    expect(sql).not.toContain("import_id");
    expect(dayExportSql({ ...r2, format: "jsonl" }, SECRET, "s1", "2026-12-07")).toContain("events.jsonl.gz', '" + KEY_ID);
    expect(dayExportSql({ ...r2, format: "jsonl" }, SECRET, "s1", "2026-12-07")).toContain("'JSONEachRow')");
    expect(checkSql(r2, SECRET)).toContain("logbeam/_logbeam/check.jsonl");
    expect(dayBounds("2026-12-07")).toEqual({ start: "2026-12-07 00:00:00.000", end: "2026-12-08 00:00:00.000" });
    expect(literal("a'b\\c")).toBe("'a\\'b\\\\c'");
  });

  it("keeps keys out of error messages", () => {
    expect(cleanError(new Error(`Access denied for ${KEY_ID} using ${SECRET}\n at x`), SECRET, KEY_ID)).toBe("Access denied for *** using *** at x");
    expect(cleanError("x".repeat(400)).length).toBe(300);
  });
});

describe("nightly days", () => {
  const now = new Date("2026-12-08T00:45:00Z");
  it("owes yesterday first, then each day after the last one written, a week back at most", () => {
    expect(daysDue({ lastExportedDay: null }, now)).toEqual(["2026-12-07"]);
    expect(daysDue({ lastExportedDay: "2026-12-07" }, now)).toEqual([]);
    expect(daysDue({ lastExportedDay: "2026-12-05" }, now)).toEqual(["2026-12-06", "2026-12-07"]);
    expect(daysDue({ lastExportedDay: "2026-10-01" }, now)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"]);
  });
});

const box = createSecretBox(randomBytes(32));

function recordingWriter(failOn: string[] = []) {
  const written: string[] = [];
  const writer: FileWriter = {
    async writeDay(d, secret, siteId, day) {
      if (failOn.includes(`${siteId} ${day}`)) throw new Error(`403 Forbidden for key ${d.accessKeyId} secret ${secret}`);
      written.push(`${siteId} ${day} ${secret === SECRET}`);
    },
    async check(d) {
      if (d.bucket === "denied") throw new Error("Access Denied");
    },
  };
  return { writer, written };
}

describe("warehouse engine", () => {
  const now = new Date("2026-12-08T00:45:00Z");

  it("writes what each export owes, stops an export at its first failure and tries again next run", async () => {
    const store = createMemoryWarehouseStore();
    await store.save("a", r2, box.seal(SECRET));
    await store.save("b", r2, box.seal(SECRET));
    store.rows.get("a")!.lastExportedDay = "2026-12-05";
    store.rows.get("b")!.lastExportedDay = "2026-12-04";
    const { writer, written } = recordingWriter(["b 2026-12-06"]);
    const engine = createWarehouseEngine({ store, writer, box, now: () => now });
    expect(await engine.run()).toEqual({ exports: 2, files: 3, failed: 1 });
    expect(written).toEqual(["a 2026-12-06 true", "a 2026-12-07 true", "b 2026-12-05 true"]);
    expect(store.rows.get("a")).toMatchObject({ lastExportedDay: "2026-12-07", lastError: null, lastRunAt: now });
    expect(store.rows.get("b")).toMatchObject({ lastExportedDay: "2026-12-05", lastError: "2026-12-06: 403 Forbidden for key *** secret ***" });

    const next = createWarehouseEngine({ store, writer: recordingWriter().writer, box, now: () => now });
    expect(await next.run()).toEqual({ exports: 1, files: 2, failed: 0 });
    expect(store.rows.get("b")).toMatchObject({ lastExportedDay: "2026-12-07", lastError: null });
    expect(await next.run()).toEqual({ exports: 0, files: 0, failed: 0 });
  });

  it("caps the files of one run and reports keys it cannot open", async () => {
    const store = createMemoryWarehouseStore();
    await store.save("a", r2, box.seal(SECRET));
    store.rows.get("a")!.lastExportedDay = "2026-11-01";
    await store.save("z", r2, "v1.not.sealed");
    const { writer, written } = recordingWriter();
    expect(await createWarehouseEngine({ store, writer, box, now: () => now, maxFiles: 3 }).run()).toEqual({ exports: 1, files: 3, failed: 0 });
    expect(written).toHaveLength(3);
    expect(await createWarehouseEngine({ store, writer, box, now: () => now }).run()).toMatchObject({ failed: 1 });
    expect(store.rows.get("z")!.lastError).toMatch(/cannot be opened/);
  });

  it("keeps progress for new keys and starts over for a new place", async () => {
    const store = createMemoryWarehouseStore();
    await store.save("a", r2, box.seal(SECRET));
    await store.markExported("a", "2026-12-07", now);
    await store.markExported("a", "2026-12-01", now);
    expect(store.rows.get("a")!.lastExportedDay).toBe("2026-12-07");
    await store.save("a", { ...r2, accessKeyId: "AKIAIOSFODNN7OTHER1" }, box.seal(SECRET));
    expect(store.rows.get("a")!.lastExportedDay).toBe("2026-12-07");
    await store.save("a", { ...r2, bucket: "other" }, box.seal(SECRET));
    expect(store.rows.get("a")!.lastExportedDay).toBeNull();
  });
});

describe("/api/v1/exports", () => {
  const TOKENS: Record<string, Principal> = {
    write: { tokenId: "t1", workspaceId: "w1", siteIds: ["s1"], scopes: ["analytics:read", "analytics:write"] },
    read: { tokenId: "t2", workspaceId: "w1", siteIds: ["s1"], scopes: ["analytics:read"] },
  };
  const setup = (withBox = true) => {
    const store = createMemoryWarehouseStore();
    const api = createWarehouseApi({ auth: { verify: async (s) => TOKENS[s] ?? null }, store, writer: recordingWriter().writer, box: withBox ? box : null, limiter: createMemoryRateLimiter(100), logger: { error: vi.fn() } });
    const call = async (method: string, token: string, payload?: unknown, query = "") => {
      const res = await api(new Request(`https://app.logbeam.io/api/v1/exports${query}`, { method, headers: { authorization: `Bearer ${token}` }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) }));
      return { status: res.status, body: (await res.json()) as Record<string, any> };
    };
    return { store, call };
  };

  it("sets up an export after a check write and never shows the secret", async () => {
    const { store, call } = setup();
    expect((await call("GET", "read")).body).toEqual({ export: null });
    const res = await call("POST", "write", body());
    expect(res.status).toBe(200);
    expect(res.body.export).toMatchObject({ site_id: "s1", provider: "r2", bucket: "analytics", prefix: "logbeam", format: "parquet", access_key_id: "…MPLE", last_exported_day: null, last_error: null });
    expect(res.body.export.destination).toBe(`https://${ACCOUNT}.r2.cloudflarestorage.com/analytics/logbeam/`);
    expect(JSON.stringify(res.body)).not.toContain(SECRET);
    expect(box.open(store.rows.get("s1")!.secretSealed)).toBe(SECRET);
    expect(JSON.stringify((await call("GET", "read")).body)).not.toContain(SECRET);
  });

  it("refuses bad input, keys that cannot write, weak tokens and a missing secrets key", async () => {
    const { store, call } = setup();
    expect((await call("POST", "write", body({ bucket: "my.bucket" }))).status).toBe(400);
    const denied = await call("POST", "write", body({ bucket: "denied" }));
    expect(denied.status).toBe(400);
    expect(denied.body.error).toMatch(/could not write to https:\/\/.*\/denied\/logbeam\/ with these keys: Access Denied/);
    expect(store.rows.size).toBe(0);
    expect((await call("POST", "read", body())).status).toBe(403);
    expect((await call("GET", "nope")).status).toBe(401);
    expect((await call("DELETE", "write")).status).toBe(405);
    expect((await call("GET", "read", undefined, "?site_id=s2")).status).toBe(404);
    expect((await setup(false).call("POST", "write", body())).status).toBe(400);
  });
});

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("postgres warehouse store", () => {
  let pool: Pool;
  const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
  beforeAll(async () => {
    const setupPool = new Pool({ connectionString: url });
    await setupPool.query("DROP SCHEMA IF EXISTS warehouse_test CASCADE; CREATE SCHEMA warehouse_test");
    await setupPool.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=warehouse_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "031_warehouse_exports.sql"]) await pool.query(sql(f));
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'one')");
    await pool.query("INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES ('s1', 'w1', 'one.com', 'one', 'k1', '{}')");
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("saves, moves forward only, keeps progress for new keys, and goes with the site", async () => {
    const store = createPostgresWarehouseStore(pool);
    const now = new Date("2026-12-08T00:45:00.000Z");
    expect(await store.get("s1")).toBeNull();
    expect(await store.save("s1", r2, "sealed")).toMatchObject({ siteId: "s1", provider: "r2", location: ACCOUNT, prefix: "logbeam", lastExportedDay: null });
    await store.markExported("s1", "2026-12-07", now);
    await store.markExported("s1", "2026-12-01", now);
    expect(await store.get("s1")).toMatchObject({ lastExportedDay: "2026-12-07", lastRunAt: now, lastError: null });
    await store.markFailed("s1", "boom", now);
    expect((await store.listAll())[0]).toMatchObject({ lastError: "boom" });
    expect(await store.save("s1", { ...r2, accessKeyId: "AKIAIOSFODNN7OTHER1" }, "sealed2")).toMatchObject({ lastExportedDay: "2026-12-07", lastError: null, secretSealed: "sealed2" });
    expect(await store.save("s1", { ...r2, prefix: "" }, "sealed3")).toMatchObject({ lastExportedDay: null, prefix: "" });
    await expect(pool.query("INSERT INTO site_warehouse_exports (site_id, provider, bucket, format, access_key_id, secret_sealed) VALUES ('s1', 'ftp', 'b', 'parquet', 'k', 's')")).rejects.toThrow();
    expect(await store.remove("s1")).toBe(true);
    expect(await store.get("s1")).toBeNull();
    await store.save("s1", r2, "sealed4");
    await pool.query("DELETE FROM sites WHERE id = 's1'");
    expect(await store.listAll()).toEqual([]);
  });
});

describe("export settings view", () => {
  const row = { ...r2, siteId: "s1", secretSealed: "sealed", createdAt: new Date(), lastExportedDay: null, lastRunAt: null, lastError: null };
  it("shows status and where files go, never the secret", () => {
    expect(toExportView(row)).toMatchObject({ status: "waiting", keyHint: "…MPLE", destination: `https://${ACCOUNT}.r2.cloudflarestorage.com/analytics/logbeam/` });
    expect(exportStatus({ lastExportedDay: "2026-12-07", lastError: null })).toBe("exporting");
    expect(exportStatus({ lastExportedDay: "2026-12-07", lastError: "403" })).toBe("failing");
    expect(JSON.stringify(toExportView(row))).not.toContain("sealed");
  });
  it("names form labels in errors", () => {
    const err = (over: Record<string, unknown>) => {
      const p = parseDestination(body(over));
      return p.ok ? "" : exportFormError(p.error);
    };
    expect(err({ bucket: "Bad_Bucket" })).toBe("Bucket must be 3 to 63 lowercase letters, digits or dashes.");
    expect(err({ secret_access_key: "short" })).toMatch(/^Secret access key must be/);
    expect(err({ account_id: "nope" })).toMatch(/^Account ID must be your Cloudflare account id/);
  });
});

describe("setUpExport", () => {
  it("checks the keys before saving and seals the secret", async () => {
    const box = createSecretBox(randomBytes(32));
    const store = createMemoryWarehouseStore();
    const failing = { check: vi.fn(async () => { throw new Error(`denied for ${SECRET}`); }) };
    const bad = await setUpExport({ store, writer: failing, box }, "s1", body());
    expect(bad).toMatchObject({ ok: false, reason: "keys" });
    expect(JSON.stringify(bad)).not.toContain(SECRET);
    expect(await store.get("s1")).toBeNull();
    const good = await setUpExport({ store, writer: { check: vi.fn(async () => {}) }, box }, "s1", body());
    if (!good.ok) throw new Error(good.error);
    expect(box.open(good.export.secretSealed)).toBe(SECRET);
    expect(await setUpExport({ store, writer: { check: vi.fn(async () => {}) }, box: null }, "s1", body())).toMatchObject({ ok: false, reason: "no_secrets_key" });
    expect(await store.remove("s1")).toBe(true);
    expect(await store.remove("s1")).toBe(false);
  });
});
