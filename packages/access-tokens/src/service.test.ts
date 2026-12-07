import { describe, expect, it } from "vitest";
import {
  accessLevelOf,
  createAccessTokenService,
  createMemoryTokenStore,
  hashSecret,
  looksLikeSecret,
  MAX_TOKENS_PER_WORKSPACE,
  type MemberAccess,
  type WorkspaceDirectory,
} from "./index";

const DAY = 86_400_000;

function setup(start = "2026-12-04T10:00:00Z") {
  let t = new Date(start).getTime();
  const sites: Record<string, string[]> = { ws1: ["s1", "s2"], ws2: ["s3"] };
  const members = new Map<string, MemberAccess>([["ws1|u1", "edit"], ["ws2|u2", "edit"]]);
  const directory: WorkspaceDirectory = {
    siteIds: async (ws) => [...(sites[ws] ?? [])],
    memberAccess: async (ws, u) => members.get(`${ws}|${u}`) ?? null,
  };
  const store = createMemoryTokenStore();
  const service = createAccessTokenService({ store, directory, now: () => new Date(t) });
  return { service, store, sites, members, advance: (ms: number) => { t += ms; } };
}

const base = { workspaceId: "ws1", userId: "u1", name: "Claude Desktop", siteIds: ["s1"], expiresInDays: null };

describe("create", () => {
  it("returns the secret once and stores only its hash", async () => {
    const { service, store } = setup();
    const r = await service.create(base);
    if (!r.ok) throw new Error(r.error);
    expect(looksLikeSecret(r.secret)).toBe(true);
    expect(r.token).toMatchObject({ workspaceId: "ws1", createdBy: "u1", siteIds: ["s1"], scopes: ["analytics:read"], expiresAt: null });
    expect(r.secret.startsWith(r.token.displayPrefix)).toBe(true);
    const stored = await store.findBySecretHash(hashSecret(r.secret));
    expect(stored?.id).toBe(r.token.id);
    expect(JSON.stringify(await service.list("ws1"))).not.toContain(r.secret.slice(10));
  });

  it("generates a different secret every time", async () => {
    const { service } = setup();
    const a = await service.create(base);
    const b = await service.create(base);
    if (!a.ok || !b.ok) throw new Error("create");
    expect(a.secret).not.toBe(b.secret);
  });

  it.each([
    [{ name: "  " }, "invalid_name"],
    [{ name: "x".repeat(81) }, "invalid_name"],
    [{ siteIds: [] }, "no_sites"],
    [{ siteIds: ["s1", "s3"] }, "unknown_site"],
    [{ expiresInDays: 0 }, "invalid_expiry"],
    [{ expiresInDays: 366 }, "invalid_expiry"],
    [{ expiresInDays: 1.5 }, "invalid_expiry"],
    [{ access: "admin" }, "invalid_scope"],
    [{ access: "toString" }, "invalid_scope"],
  ] as const)("rejects %j with %s", async (patch, error) => {
    const { service } = setup();
    expect(await service.create({ ...base, ...(patch as object) })).toEqual({ ok: false, error });
  });

  it("dedupes site ids and trims the name", async () => {
    const { service } = setup();
    const r = await service.create({ ...base, name: " CI ", siteIds: ["s2", "s1", "s2"] });
    if (!r.ok) throw new Error(r.error);
    expect(r.token.name).toBe("CI");
    expect(r.token.siteIds).toEqual(["s2", "s1"]);
  });

  it("caps active tokens per workspace, and revoked ones free a slot", async () => {
    const { service } = setup();
    let last = "";
    for (let i = 0; i < MAX_TOKENS_PER_WORKSPACE; i++) {
      const r = await service.create(base);
      if (!r.ok) throw new Error(r.error);
      last = r.token.id;
    }
    expect(await service.create(base)).toEqual({ ok: false, error: "too_many_tokens" });
    await service.revoke("ws1", last);
    expect((await service.create(base)).ok).toBe(true);
  });
});

describe("verify", () => {
  it("resolves a valid secret to its workspace and sites and records use", async () => {
    const { service } = setup();
    const r = await service.create({ ...base, siteIds: ["s1", "s2"] });
    if (!r.ok) throw new Error(r.error);
    expect(await service.verify(r.secret)).toEqual({ tokenId: r.token.id, workspaceId: "ws1", userId: "u1", siteIds: ["s1", "s2"], scopes: ["analytics:read"] });
    const [listed] = await service.list("ws1");
    expect(listed?.lastUsedAt).toEqual(new Date("2026-12-04T10:00:00Z"));
  });

  it.each([undefined, null, "", "Bearer x", "lb_at_short", `lb_at_${"A".repeat(43)}`])("rejects malformed or unknown %j", async (secret) => {
    const { service } = setup();
    expect(await service.verify(secret)).toBeNull();
  });

  it("stops working immediately when revoked", async () => {
    const { service } = setup();
    const r = await service.create(base);
    if (!r.ok) throw new Error(r.error);
    expect(await service.revoke("ws1", r.token.id)).toBe(true);
    expect(await service.verify(r.secret)).toBeNull();
    expect(await service.revoke("ws1", r.token.id)).toBe(false);
  });

  it("cannot be revoked from another workspace", async () => {
    const { service } = setup();
    const r = await service.create(base);
    if (!r.ok) throw new Error(r.error);
    expect(await service.revoke("ws2", r.token.id)).toBe(false);
    expect(await service.verify(r.secret)).not.toBeNull();
  });

  it("expires at the end of its lifetime", async () => {
    const { service, advance } = setup();
    const r = await service.create({ ...base, expiresInDays: 30 });
    if (!r.ok) throw new Error(r.error);
    advance(30 * DAY - 1);
    expect(await service.verify(r.secret)).not.toBeNull();
    advance(1);
    expect(await service.verify(r.secret)).toBeNull();
  });

  it("stops working when its creator leaves the workspace", async () => {
    const { service, members } = setup();
    const r = await service.create(base);
    if (!r.ok) throw new Error(r.error);
    members.delete("ws1|u1");
    expect(await service.verify(r.secret)).toBeNull();
  });

  it.each([
    ["read", ["analytics:read"]],
    ["write", ["analytics:read", "analytics:write"]],
    ["notes", ["notes:write"]],
  ] as const)("creates %s tokens with their scopes", async (access, scopes) => {
    const { service } = setup();
    const r = await service.create({ ...base, access });
    if (!r.ok) throw new Error(r.error);
    expect(r.token.scopes).toEqual(scopes);
    expect(accessLevelOf(r.token.scopes)).toBe(access);
    expect((await service.verify(r.secret))?.scopes).toEqual(scopes);
  });

  it("drops write scopes while the creator is a viewer, and gives them back when they can edit again", async () => {
    const { service, members } = setup();
    const write = await service.create({ ...base, access: "write" });
    const notes = await service.create({ ...base, access: "notes" });
    if (!write.ok || !notes.ok) throw new Error("create");
    members.set("ws1|u1", "view");
    expect((await service.verify(write.secret))?.scopes).toEqual(["analytics:read"]);
    expect((await service.verify(notes.secret))?.scopes).toEqual([]);
    members.set("ws1|u1", "edit");
    expect((await service.verify(write.secret))?.scopes).toEqual(["analytics:read", "analytics:write"]);
  });

  it("drops sites deleted after the token was created", async () => {
    const { service, sites } = setup();
    const r = await service.create({ ...base, siteIds: ["s1", "s2"] });
    if (!r.ok) throw new Error(r.error);
    sites.ws1 = ["s2"];
    expect((await service.verify(r.secret))?.siteIds).toEqual(["s2"]);
  });
});
