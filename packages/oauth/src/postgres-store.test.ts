import type { WorkspaceDirectory } from "@logbeam/access-tokens";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createOAuthService, PostgresOAuthStore, REFRESH_TTL_MS, s256 } from "./index";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const SCHEMA = "oauth_test";
const url = process.env.TEST_DATABASE_URL;
const sql = (name: string) => readFileSync(new URL(`../../../db/postgres/${name}`, import.meta.url), "utf8");
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(60);

describe.skipIf(!url)("postgres oauth store", () => {
  let pool: Pool;
  let t = new Date("2026-12-08T10:00:00Z").getTime();
  const directory: WorkspaceDirectory = { siteIds: async () => ["s1", "s2"], memberAccess: async () => "edit" };
  const service = () => createOAuthService({ store: new PostgresOAuthStore(pool), directory, issuer: "https://logbeam.io", resource: "https://logbeam.io/api/mcp", now: () => new Date(t) });

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE; CREATE SCHEMA ${SCHEMA}`);
    await admin.end();
    pool = new Pool({ connectionString: url, options: `-c search_path=${SCHEMA}` });
    await pool.query(sql("001_auth.sql"));
    await pool.query(sql("025_oauth.sql"));
    await pool.query(sql("025_oauth.sql")); // safe to run twice
  });
  beforeEach(async () => {
    t = new Date("2026-12-08T10:00:00Z").getTime();
    await pool.query("TRUNCATE oauth_clients, oauth_grants, oauth_tokens, memberships, workspaces, users CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'a@b.co', 'x')");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('ws1', 'W')");
  });
  afterAll(async () => {
    await pool?.end();
  });

  async function connect() {
    const oauth = service();
    const reg = await oauth.register({ client_name: "Claude", redirect_uris: [REDIRECT] });
    if (!reg.ok) throw new Error();
    const clientId = reg.body.client_id as string;
    const check = await oauth.checkAuthorize({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: s256(VERIFIER), code_challenge_method: "S256" });
    if (!check.ok) throw new Error();
    const a = await oauth.approve(check.request, { workspaceId: "ws1", userId: "u1", siteIds: ["s2", "s1"], access: "write" });
    if (!a.ok) throw new Error(a.error);
    const code = new URL(a.redirect).searchParams.get("code")!;
    return { clientId, code, tokens: await oauth.token({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER, redirect_uri: REDIRECT }) };
  }

  it("runs the whole flow: register, approve, exchange, verify, refresh, list, disconnect", async () => {
    const { clientId, tokens } = await connect();
    if (!tokens.ok) throw new Error(JSON.stringify(tokens.body));
    const oauth = service();
    expect(await oauth.verifyAccessToken(tokens.body.access_token)).toMatchObject({ workspaceId: "ws1", userId: "u1", siteIds: ["s2", "s1"], scopes: ["analytics:read", "analytics:write"] });
    const next = await oauth.token({ grant_type: "refresh_token", client_id: clientId, refresh_token: tokens.body.refresh_token });
    expect(next.ok).toBe(true);
    const [conn] = await oauth.listConnections("ws1");
    expect(conn).toMatchObject({ clientId, clientName: "Claude", clientRedirectUris: [REDIRECT], resource: "https://logbeam.io/api/mcp", revokedAt: null });
    expect(conn!.lastUsedAt).toBeInstanceOf(Date);
    expect(await oauth.disconnect("ws1", conn!.id)).toBe(true);
    expect(await oauth.disconnect("ws1", conn!.id)).toBe(false);
    expect(await oauth.listConnections("ws1")).toEqual([]);
  });

  it("lists only approvals whose code was redeemed", async () => {
    const oauth = service();
    const reg = await oauth.register({ client_name: "Claude", redirect_uris: [REDIRECT] });
    if (!reg.ok) throw new Error();
    const check = await oauth.checkAuthorize({ response_type: "code", client_id: reg.body.client_id as string, redirect_uri: REDIRECT, code_challenge: s256(VERIFIER), code_challenge_method: "S256" });
    if (!check.ok) throw new Error();
    expect((await oauth.approve(check.request, { workspaceId: "ws1", userId: "u1", siteIds: ["s1"], access: "read" })).ok).toBe(true);
    expect(await oauth.listConnections("ws1")).toEqual([]);
  });

  it("spends a code once, even when two exchanges race", async () => {
    const { clientId, code } = await connect();
    const store = new PostgresOAuthStore(pool);
    const { rows } = await pool.query("SELECT hash FROM oauth_tokens WHERE kind = 'code'");
    expect(await store.markUsed(rows[0]!.hash, new Date(t))).toBe(false); // already spent by connect()
    const again = await service().token({ grant_type: "authorization_code", client_id: clientId, code, code_verifier: VERIFIER });
    expect(!again.ok && again.body.error).toBe("invalid_grant");
    const { rows: grants } = await pool.query("SELECT revoked_at FROM oauth_grants");
    expect(grants[0]!.revoked_at).not.toBeNull();
  });

  it("refuses a half-built code row and scopes outside the OAuth set", async () => {
    await connect();
    const { rows } = await pool.query("SELECT id FROM oauth_grants");
    await expect(pool.query("INSERT INTO oauth_tokens (hash, kind, grant_id, expires_at) VALUES ('h', 'code', $1, now())", [rows[0]!.id])).rejects.toThrow();
    await expect(pool.query("UPDATE oauth_grants SET scopes = ARRAY['notes:write']")).rejects.toThrow();
  });

  it("purges expired tokens and unused apps", async () => {
    await connect();
    await service().register({ client_name: "Nobody", redirect_uris: [REDIRECT] });
    t += REFRESH_TTL_MS + 8 * 24 * 3600_000;
    expect(await service().purge()).toBe(4);
    const { rows } = await pool.query("SELECT name FROM oauth_clients");
    expect(rows.map((r) => r.name)).toEqual(["Claude"]);
  });
});
