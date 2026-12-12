import { readFileSync } from "node:fs";
import { createPostgresLimiter } from "@logbeam/auth";
import { Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPostgresAlertRecipientStore } from "./postgres-store";
import { createAlertRecipientService } from "./service";
import type { AlertRecipientStore, NewRecipient } from "./types";

// Runs against a real Postgres when TEST_DATABASE_URL is set (CI does); skipped otherwise.
// Uses its own schema, because other packages' Postgres tests run in parallel against the same database.
const url = process.env.TEST_DATABASE_URL;
const sql = (f: string) => readFileSync(new URL(`../../../../db/postgres/${f}`, import.meta.url), "utf8");
const T0 = new Date("2026-12-12T10:00:00Z");
const T1 = new Date("2026-12-12T11:00:00Z");

const fresh = (email: string, over: Partial<NewRecipient> = {}): NewRecipient => ({
  id: `id-${email}`,
  siteId: "s1",
  email,
  addedBy: "u1",
  confirmTokenHash: `hash-${email}`,
  confirmSentAt: T0,
  stopToken: `stop-${email}-${"x".repeat(20)}`,
  ...over,
});

describe.skipIf(!url)("postgres alert recipient store", () => {
  let pool: Pool;
  let store: AlertRecipientStore;

  beforeAll(async () => {
    const admin = new Pool({ connectionString: url, max: 1 });
    await admin.query("DROP SCHEMA IF EXISTS alert_recipients_test CASCADE; CREATE SCHEMA alert_recipients_test");
    await admin.end();
    pool = new Pool({ connectionString: url, options: "-c search_path=alert_recipients_test" });
    for (const f of ["001_auth.sql", "002_sites.sql", "017_auth_rate_limits.sql", "037_alert_recipients.sql", "037_alert_recipients.sql"]) await pool.query(sql(f));
    store = createPostgresAlertRecipientStore(pool);
  });
  beforeEach(async () => {
    await pool.query("TRUNCATE users, workspaces, auth_rate_limits CASCADE");
    await pool.query("INSERT INTO users (id, email, password_hash) VALUES ('u1', 'ana@acme.com', 'x')");
    await pool.query("INSERT INTO workspaces (id, name) VALUES ('w1', 'Acme')");
    await pool.query(
      `INSERT INTO sites (id, workspace_id, domain, name, public_key, allowed_origins) VALUES
       ('s1', 'w1', 'acme.com', 'Acme', 'k1', ARRAY['https://acme.com']), ('s2', 'w1', 'two.com', 'Two', 'k2', ARRAY['https://two.com'])`,
    );
  });
  afterAll(async () => {
    await pool?.end();
  });

  it("adds under the cap, once per address per site, and lists oldest first", async () => {
    expect(await store.add(fresh("b@x.com", { confirmSentAt: T1 }), 2)).toBe("added");
    expect(await store.add(fresh("a@x.com"), 2)).toBe("added");
    expect(await store.add(fresh("a@x.com", { id: "other", confirmTokenHash: "h2", stopToken: "s".repeat(30) }), 2)).toBe("exists");
    expect(await store.add(fresh("c@x.com"), 2)).toBe("limit");
    expect(await store.add(fresh("c@x.com", { siteId: "s2" }), 2)).toBe("added");
    const list = await store.list("s1");
    expect(list.map((r) => [r.email, r.createdAt])).toEqual([
      ["a@x.com", T0],
      ["b@x.com", T1],
    ]);
    expect(list[0]).toMatchObject({ siteId: "s1", addedBy: "u1", confirmedAt: null, stoppedAt: null, confirmTokenHash: "hash-a@x.com" });
  });

  it("refuses an address that is not lower-cased", async () => {
    await expect(store.add(fresh("Ana@x.com"), 10)).rejects.toThrow();
  });

  it("renews, confirms and stops, each only from the right state", async () => {
    await store.add(fresh("a@x.com"), 10);
    expect(await store.renewConfirm("s2", "id-a@x.com", "new", T1)).toBeNull();
    expect(await store.renewConfirm("s1", "id-a@x.com", "new", T1)).toMatchObject({ confirmTokenHash: "new", confirmSentAt: T1 });
    expect(await store.findByConfirmHash("hash-a@x.com")).toBeNull();
    expect((await store.findByConfirmHash("new"))?.email).toBe("a@x.com");
    expect((await store.confirm("id-a@x.com", T1))?.confirmedAt).toEqual(T1);
    expect(await store.confirm("id-a@x.com", T1)).toBeNull();
    expect(await store.renewConfirm("s1", "id-a@x.com", "newer", T1)).toBeNull();
    const stop = (await store.list("s1"))[0]!.stopToken;
    expect((await store.findByStopToken(stop))?.id).toBe("id-a@x.com");
    expect((await store.stop("id-a@x.com", T1))?.stoppedAt).toEqual(T1);
    expect(await store.stop("id-a@x.com", T1)).toBeNull();
  });

  it("removes only the site's own address, and goes with the site", async () => {
    await store.add(fresh("a@x.com"), 10);
    await store.add(fresh("b@x.com", { siteId: "s2" }), 10);
    expect(await store.remove("s2", "id-a@x.com")).toBe(false);
    expect(await store.remove("s1", "id-a@x.com")).toBe(true);
    await pool.query("DELETE FROM sites WHERE id = 's2'");
    expect(await store.list("s2")).toEqual([]);
  });

  it("keeps the address when the person who added it is deleted", async () => {
    await store.add(fresh("a@x.com"), 10);
    await pool.query("DELETE FROM users WHERE id = 'u1'");
    expect((await store.list("s1"))[0]?.addedBy).toBeNull();
  });

  it("works end to end with the service and the shared rate limit table", async () => {
    const service = createAlertRecipientService({
      store,
      siteLimiter: createPostgresLimiter(pool, { name: "alert-recipient-site", max: 20, windowMs: 86_400_000 }),
      addressLimiter: createPostgresLimiter(pool, { name: "alert-recipient-address", max: 3, windowMs: 86_400_000 }),
    });
    const added = await service.add({ siteId: "s1", email: "Dev@Agency.com", addedBy: "u1", adminEmails: ["ana@acme.com"] });
    if (!added.ok) throw new Error(added.error);
    expect((await service.confirm(added.send.token)).state).toBe("active");
    expect(await service.active("s1")).toEqual([{ email: "dev@agency.com", stopToken: added.send.recipient.stopToken }]);
    await service.stop(added.send.recipient.stopToken);
    expect(await service.active("s1")).toEqual([]);
  });
});
