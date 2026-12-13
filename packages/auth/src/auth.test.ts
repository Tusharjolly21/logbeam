import { describe, expect, it } from "vitest";
import { createAuthService, createGuards, createLimiter, createMemoryStore, hashPassword, limitAddress, verifyPassword } from "./index";

const PW = "correct horse battery";
function setup(start = new Date("2026-12-04T10:00:00Z")) {
  let t = start.getTime();
  const store = createMemoryStore();
  const service = createAuthService({ store, now: () => new Date(t), limiter: createLimiter(() => t) });
  return { store, service, advance: (ms: number) => void (t += ms) };
}

describe("password", () => {
  it("round-trips and rejects wrong or malformed hashes", async () => {
    const h = await hashPassword(PW);
    expect(h.startsWith("scrypt:16384:8:1:")).toBe(true);
    expect(await verifyPassword(PW, h)).toBe(true);
    expect(await verifyPassword("nope", h)).toBe(false);
    expect(await verifyPassword(PW, "garbage")).toBe(false);
    expect(await verifyPassword(PW, "scrypt:99999999:8:1:aa:bb")).toBe(false);
  });
});

describe("auth service", () => {
  it("signs up with a workspace and resolves the session", async () => {
    const { service } = setup();
    const r = await service.signUp("Ada@Example.com", PW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = await service.resolveSession(r.value.token);
    expect(s?.user.email).toBe("Ada@Example.com");
    expect(s?.workspace.role).toBe("owner");
  });
  it("validates email and password and blocks duplicates case-insensitively", async () => {
    const { service } = setup();
    expect(await service.signUp("nope", PW)).toEqual({ ok: false, error: "invalid_email" });
    expect(await service.signUp("a@b.co", "short")).toEqual({ ok: false, error: "weak_password" });
    await service.signUp("a@b.co", PW);
    expect(await service.signUp("A@B.co", PW)).toEqual({ ok: false, error: "email_taken" });
  });
  it("signs in, rejects bad credentials, and signs out", async () => {
    const { service } = setup();
    await service.signUp("a@b.co", PW);
    expect((await service.signIn("a@b.co", "wrongpassword!", "ip1")).ok).toBe(false);
    const ok = await service.signIn("A@b.co", PW, "ip1");
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    await service.signOut(ok.value.token);
    expect(await service.resolveSession(ok.value.token)).toBeNull();
  });
  it("expires sessions after 30 days", async () => {
    const { service, advance } = setup();
    const r = await service.signUp("a@b.co", PW);
    if (!r.ok) throw new Error("signup");
    advance(29 * 86400_000);
    expect(await service.resolveSession(r.value.token)).not.toBeNull();
    advance(2 * 86400_000);
    expect(await service.resolveSession(r.value.token)).toBeNull();
  });
  it("rate limits repeated failures, then recovers after the window", async () => {
    const { service, advance } = setup();
    await service.signUp("a@b.co", PW);
    for (let i = 0; i < 5; i++) await service.signIn("a@b.co", "wrongpassword!", "ip1");
    expect(await service.signIn("a@b.co", PW, "ip1")).toEqual({ ok: false, error: "rate_limited" });
    expect((await service.signIn("a@b.co", PW, "ip2")).ok).toBe(true);
    advance(16 * 60_000);
    expect((await service.signIn("a@b.co", PW, "ip1")).ok).toBe(true);
  });
  it("caps sign-ups per client, counting only well-formed attempts", async () => {
    const { service, advance } = setup();
    expect(await service.signUp("nope", PW, "ip1")).toEqual({ ok: false, error: "invalid_email" });
    for (let i = 0; i < 5; i++) expect((await service.signUp(`u${i}@b.co`, PW, "ip1")).ok).toBe(true);
    expect(await service.signUp("u5@b.co", PW, "ip1")).toEqual({ ok: false, error: "rate_limited" });
    expect((await service.signUp("u5@b.co", PW, "ip2")).ok).toBe(true);
    advance(61 * 60_000);
    expect((await service.signUp("u6@b.co", PW, "ip1")).ok).toBe(true);
  });
  it("waits for a limiter that answers asynchronously", async () => {
    const taken: string[] = [];
    const limiter = {
      take: async (k: string) => taken.filter((f) => f === k).length < 2 && taken.push(k) > 0,
      allow: async () => true,
      fail: async () => {},
      reset: async () => {},
    };
    const service = createAuthService({ store: createMemoryStore(), limiter });
    await service.signUp("a@b.co", PW);
    await service.signIn("a@b.co", "wrongpassword!", "ip");
    await service.signIn("a@b.co", "wrongpassword!", "ip");
    expect(taken).toEqual(["ip|a@b.co", "ip|a@b.co"]);
    expect(await service.signIn("a@b.co", PW, "ip")).toEqual({ ok: false, error: "rate_limited" });
  });
  it("counts every guess before checking it, so a burst of simultaneous guesses gets only 5", async () => {
    const { service } = setup();
    await service.signUp("a@b.co", PW);
    const results = await Promise.all(Array.from({ length: 20 }, () => service.signIn("a@b.co", "wrongpassword!", "ip1")));
    expect(results.filter((r) => !r.ok && r.error === "invalid_credentials")).toHaveLength(5);
    expect(results.filter((r) => !r.ok && r.error === "rate_limited")).toHaveLength(15);
  });
  it("caps guesses per account however many addresses they come from", async () => {
    const { service, advance } = setup();
    await service.signUp("a@b.co", PW);
    for (let i = 0; i < 30; i++) expect(await service.signIn("a@b.co", "wrongpassword!", `ip${i}`)).toEqual({ ok: false, error: "invalid_credentials" });
    expect(await service.signIn("a@b.co", "wrongpassword!", "ip-new")).toEqual({ ok: false, error: "rate_limited" });
    expect(await service.signIn("a@b.co", PW, null)).toEqual({ ok: false, error: "rate_limited" });
    advance(61 * 60_000);
    expect((await service.signIn("a@b.co", PW, null)).ok).toBe(true);
  });
  it("counts look-alike spellings of an address as the same account", async () => {
    const { service } = setup();
    await service.signUp("info@b.co", PW);
    for (const spelling of ["info@b.co", "\u0130nfo@b.co", "INFO@b.co", "i\u0307nfo@b.co", "info@b.co"]) await service.signIn(spelling, "wrongpassword!", "ip1");
    expect(await service.signIn("info@b.co", PW, "ip1")).toEqual({ ok: false, error: "rate_limited" });
    expect(limitAddress("\u0130nfo@B.co")).toBe("info@b.co");
  });
  it("does not store the raw token", async () => {
    const { service, store } = setup();
    const r = await service.signUp("a@b.co", PW);
    if (!r.ok) throw new Error("signup");
    expect(await store.findSession(r.value.token)).toBeNull();
  });
});

describe("guards", () => {
  it("requireUser returns the user or redirects", async () => {
    const { service } = setup();
    const r = await service.signUp("a@b.co", PW);
    if (!r.ok) throw new Error("signup");
    const redirect = (): never => { throw new Error("REDIRECT /login"); };
    const authed = createGuards({ service, getToken: () => r.value.token, redirectToLogin: redirect });
    expect((await authed.requireUser()).email).toBe("a@b.co");
    expect((await authed.getCurrentWorkspace()).role).toBe("owner");
    const anon = createGuards({ service, getToken: () => undefined, redirectToLogin: redirect });
    expect(await anon.currentUser()).toBeNull();
    await expect(anon.requireUser()).rejects.toThrow("REDIRECT /login");
  });
});

describe("workspace admins", () => {
  it("lists the people who manage a workspace", async () => {
    const { service, store } = setup();
    const up = await service.signUp("ana@example.com", PW);
    if (!up.ok) throw new Error(up.error);
    const ws = await store.firstWorkspaceFor(up.value.user.id);
    expect(await store.listWorkspaceAdmins(ws!.id)).toEqual([{ id: up.value.user.id, email: "ana@example.com", name: null, emailVerifiedAt: null }]);
    expect(await store.listWorkspaceAdmins("nope")).toEqual([]);
  });
});
