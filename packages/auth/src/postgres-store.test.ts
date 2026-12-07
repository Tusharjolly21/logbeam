import { readFileSync } from "node:fs";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAuthService, createGuards, createPostgresStore, type AuthNotifier } from "./index";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
const url = process.env.TEST_DATABASE_URL;
const PW = "correct horse battery";

describe.skipIf(!url)("postgres store", () => {
  let pool: Pool;
  beforeAll(async () => {
    // Own schema, so this can run in parallel with other packages' tests on the same database.
    const setup = new Pool({ connectionString: url });
    await setup.query("DROP SCHEMA IF EXISTS auth_test CASCADE; CREATE SCHEMA auth_test");
    await setup.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=auth_test" });
    for (const f of ["001_auth.sql", "011_email_auth.sql"]) {
      await pool.query(readFileSync(new URL(`../../../db/postgres/${f}`, import.meta.url), "utf8"));
    }
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE auth_tokens, sessions, memberships, workspaces, users CASCADE");
  });
  afterAll(async () => { await pool?.end(); });

  it("runs the full sign-up, sign-in, resolve and sign-out flow", async () => {
    const service = createAuthService({ store: createPostgresStore(pool) });
    const up = await service.signUp("Ada@Example.com", PW);
    expect(up.ok).toBe(true);
    if (!up.ok) return;
    const session = await service.resolveSession(up.value.token);
    expect(session?.user.email).toBe("Ada@Example.com");
    expect(session?.workspace.role).toBe("owner");

    const inn = await service.signIn("ada@example.com", PW, "ip");
    expect(inn.ok).toBe(true);
    await service.signOut(up.value.token);
    expect(await service.resolveSession(up.value.token)).toBeNull();
  });

  it("rejects a duplicate email case-insensitively and creates nothing extra", async () => {
    const service = createAuthService({ store: createPostgresStore(pool) });
    await service.signUp("a@b.co", PW);
    expect(await service.signUp("A@B.co", PW)).toEqual({ ok: false, error: "email_taken" });
    const counts = await pool.query("SELECT (SELECT count(*) FROM users)::int u, (SELECT count(*) FROM workspaces)::int w, (SELECT count(*) FROM memberships)::int m");
    expect(counts.rows[0]).toEqual({ u: 1, w: 1, m: 1 });
  });

  it("stores only the token hash and expires sessions", async () => {
    let t = new Date("2026-12-04T10:00:00Z").getTime();
    const service = createAuthService({ store: createPostgresStore(pool), now: () => new Date(t) });
    const up = await service.signUp("a@b.co", PW);
    if (!up.ok) throw new Error("signup");
    const raw = await pool.query("SELECT token_hash FROM sessions");
    expect(raw.rows[0].token_hash).not.toBe(up.value.token);
    t += 31 * 86400_000;
    expect(await service.resolveSession(up.value.token)).toBeNull();
    expect((await pool.query("SELECT count(*)::int c FROM sessions")).rows[0].c).toBe(0);
  });

  it("guards work end to end on Postgres", async () => {
    const service = createAuthService({ store: createPostgresStore(pool) });
    const up = await service.signUp("a@b.co", PW);
    if (!up.ok) throw new Error("signup");
    const g = createGuards({ service, getToken: () => up.value.token, redirectToLogin: () => { throw new Error("login"); } });
    expect((await g.requireUser()).email).toBe("a@b.co");
    expect((await g.getCurrentWorkspace()).name).toBe("a's workspace");
  });

  it("resets a password with a single-use link and revokes old sessions", async () => {
    const tokens: string[] = [];
    const notifier: AuthNotifier = { passwordReset: async (_u, t) => void tokens.push(t), emailVerification: async (_u, t) => void tokens.push(t) };
    const service = createAuthService({ store: createPostgresStore(pool), notifier });
    const up = await service.signUp("a@b.co", PW);
    if (!up.ok) throw new Error("signup");
    await service.requestPasswordReset("A@B.co", "ip");
    const raw = await pool.query("SELECT token_hash, purpose FROM auth_tokens");
    expect(raw.rows).toHaveLength(1);
    expect(raw.rows[0]).toMatchObject({ purpose: "password_reset" });
    expect(raw.rows[0].token_hash).not.toBe(tokens[0]);

    const r = await service.resetPassword(tokens[0]!, "another long passphrase");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(await service.resolveSession(up.value.token)).toBeNull();
    expect(await service.resolveSession(r.value.token)).not.toBeNull();
    expect(await service.resetPassword(tokens[0]!, "another long passphrase")).toEqual({ ok: false, error: "invalid_token" });
    expect((await service.signIn("a@b.co", "another long passphrase", "ip")).ok).toBe(true);
  });

  it("verifies an email once and keeps the first verification time", async () => {
    let t = new Date("2026-12-07T10:00:00Z").getTime();
    const tokens: string[] = [];
    const notifier: AuthNotifier = { passwordReset: async (_u, x) => void tokens.push(x), emailVerification: async (_u, x) => void tokens.push(x) };
    const service = createAuthService({ store: createPostgresStore(pool), notifier, now: () => new Date(t) });
    const up = await service.signUp("a@b.co", PW);
    if (!up.ok) throw new Error("signup");
    expect(up.value.user.emailVerifiedAt).toBeNull();
    await service.sendEmailVerification(up.value.user.id);
    expect((await service.verifyEmail(tokens[0]!)).ok).toBe(true);
    t += 60_000;
    await service.requestPasswordReset("a@b.co", "ip");
    await service.resetPassword(tokens[1]!, "another long passphrase");
    const row = await pool.query("SELECT email_verified_at FROM users");
    expect(new Date(row.rows[0].email_verified_at)).toEqual(new Date("2026-12-07T10:00:00Z"));
  });

  it("does not let an expired token through", async () => {
    let t = new Date("2026-12-07T10:00:00Z").getTime();
    const tokens: string[] = [];
    const notifier: AuthNotifier = { passwordReset: async (_u, x) => void tokens.push(x), emailVerification: async (_u, x) => void tokens.push(x) };
    const service = createAuthService({ store: createPostgresStore(pool), notifier, now: () => new Date(t) });
    const up = await service.signUp("a@b.co", PW);
    if (!up.ok) throw new Error("signup");
    await service.sendEmailVerification(up.value.user.id);
    t += 25 * 3600_000;
    expect(await service.verifyEmail(tokens[0]!)).toEqual({ ok: false, error: "invalid_token" });
  });

  it("lists owners and admins of a workspace, not viewers", async () => {
    const service = createAuthService({ store: createPostgresStore(pool) });
    const a = await service.signUp("a@b.co", PW);
    const v = await service.signUp("v@b.co", PW);
    if (!a.ok || !v.ok) throw new Error("signup");
    const store = createPostgresStore(pool);
    const ws = (await store.firstWorkspaceFor(a.value.user.id))!;
    await pool.query("INSERT INTO memberships (workspace_id, user_id, role) VALUES ($1, $2, 'viewer')", [ws.id, v.value.user.id]);
    expect((await store.listWorkspaceAdmins(ws.id)).map((u) => u.email)).toEqual(["a@b.co"]);
  });
});
