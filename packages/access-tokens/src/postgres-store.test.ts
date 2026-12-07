import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAccessTokenService, createPostgresTokenStore, type WorkspaceDirectory } from "./index";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const SCHEMA = "access_tokens_test";
const url = process.env.TEST_DATABASE_URL;
const sql = (name: string) => readFileSync(new URL(`../../../db/postgres/${name}`, import.meta.url), "utf8");

describe.skipIf(!url)("postgres token store", () => {
  let pool: Pool;
  let t = new Date("2026-12-04T10:00:00Z").getTime();
  const directory: WorkspaceDirectory = { siteIds: async () => ["s1", "s2"], memberAccess: async () => "edit" };
  const service = () => createAccessTokenService({ store: createPostgresTokenStore(pool), directory, now: () => new Date(t) });

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);
    await admin.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    await pool.query(sql("001_auth.sql"));
    await pool.query(sql("005_access_tokens.sql"));
    await pool.query(sql("022_access_token_scopes.sql"));
    await pool.query(sql("022_access_token_scopes.sql")); // safe to run twice
  });
  beforeEach(async () => {
    t = new Date("2026-12-04T10:00:00Z").getTime();
    await pool.query("TRUNCATE access_tokens, sessions, memberships, workspaces, users CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'a@b.co', 'x')");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('ws1', 'W'), ('ws2', 'V')");
  });
  afterAll(async () => { await pool?.end(); });

  it("round-trips a token and verifies it", async () => {
    const r = await service().create({ workspaceId: "ws1", userId: "u1", name: "Cursor", siteIds: ["s2", "s1"], expiresInDays: 7 });
    if (!r.ok) throw new Error(r.error);
    const [listed] = await service().list("ws1");
    expect(listed).toEqual(r.token);
    expect(await service().verify(r.secret)).toMatchObject({ workspaceId: "ws1", siteIds: ["s2", "s1"], scopes: ["analytics:read"] });
    const raw = await pool.query("SELECT secret_hash FROM access_tokens");
    expect(raw.rows[0].secret_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(raw.rows[0].secret_hash).not.toBe(r.secret);
  });

  it("revokes only within the owning workspace", async () => {
    const r = await service().create({ workspaceId: "ws1", userId: "u1", name: "x", siteIds: ["s1"], expiresInDays: null });
    if (!r.ok) throw new Error(r.error);
    expect(await service().revoke("ws2", r.token.id)).toBe(false);
    expect(await service().revoke("ws1", r.token.id)).toBe(true);
    expect(await service().revoke("ws1", r.token.id)).toBe(false);
    expect(await service().verify(r.secret)).toBeNull();
  });

  it("writes last_used_at at most once a minute", async () => {
    const r = await service().create({ workspaceId: "ws1", userId: "u1", name: "x", siteIds: ["s1"], expiresInDays: null });
    if (!r.ok) throw new Error(r.error);
    const lastUsed = async () => (await service().list("ws1"))[0]?.lastUsedAt?.toISOString();
    await service().verify(r.secret);
    expect(await lastUsed()).toBe("2026-12-04T10:00:00.000Z");
    t += 30_000;
    await service().verify(r.secret);
    expect(await lastUsed()).toBe("2026-12-04T10:00:00.000Z");
    t += 31_000;
    await service().verify(r.secret);
    expect(await lastUsed()).toBe("2026-12-04T10:01:01.000Z");
  });

  it("rejects scopes and empty site lists at the database too", async () => {
    const insert = (sites: string, scopes: string) =>
      pool.query(`INSERT INTO access_tokens (id, workspace_id, created_by, name, site_ids, scopes, display_prefix, secret_hash)
                  VALUES ('t', 'ws1', 'u1', 'n', ${sites}, ${scopes}, 'p', 'h')`);
    await expect(insert("'{}'", "'{analytics:read}'")).rejects.toThrow();
    await expect(insert("'{s1}'", "'{analytics:delete}'")).rejects.toThrow();
    await expect(insert("'{s1}'", "'{}'")).rejects.toThrow();
  });

  it("stores every access level", async () => {
    for (const access of ["read", "write", "notes"] as const) {
      const r = await service().create({ workspaceId: "ws1", userId: "u1", name: access, siteIds: ["s1"], access, expiresInDays: null });
      if (!r.ok) throw new Error(r.error);
      expect((await service().verify(r.secret))?.scopes).toEqual(r.token.scopes);
    }
  });

  it("deletes tokens with their workspace", async () => {
    const r = await service().create({ workspaceId: "ws1", userId: "u1", name: "x", siteIds: ["s1"], expiresInDays: null });
    if (!r.ok) throw new Error(r.error);
    await pool.query("DELETE FROM workspaces WHERE id = 'ws1'");
    expect(await service().verify(r.secret)).toBeNull();
  });
});
