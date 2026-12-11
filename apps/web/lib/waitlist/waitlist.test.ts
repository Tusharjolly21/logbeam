import { describe, expect, it } from "vitest";
import { createLimiter } from "@logbeam/auth";
import { hashLeaveToken, isLeaveToken, newLeaveToken, normalizeEmail, sourcePath } from "./core";
import { leaveUrl, welcomeEmail } from "./emails";
import { MemoryWaitlistStore } from "./memory-store";
import { createWaitlistService, joinErrorMessage } from "./service";

const T0 = new Date("2026-12-11T10:00:00Z");

function setup(max = 10) {
  const store = new MemoryWaitlistStore();
  let n = 0;
  const service = createWaitlistService({ store, limiter: createLimiter(() => T0.getTime(), max, 3_600_000), now: () => T0, newToken: () => `tok${String(++n).padStart(40, "0")}` });
  return { store, service };
}

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com"));
  it.each(["", "ada", "ada@", "@x.com", "ada@x", "a b@x.com", "ada@x.c", "<a@x.com>", "a@x.com,b@y.com"])("refuses %j", (e) => expect(normalizeEmail(e)).toBeNull());
  it("refuses non-strings and addresses longer than 254", () => {
    expect(normalizeEmail(null)).toBeNull();
    expect(normalizeEmail(`${"a".repeat(250)}@x.com`)).toBeNull();
  });
});

describe("sourcePath", () => {
  it("keeps a same-site path without its query", () => {
    expect(sourcePath("/pricing")).toBe("/pricing");
    expect(sourcePath("/compare/plausible?utm_source=x#faq")).toBe("/compare/plausible");
  });
  it.each(["", "pricing", "//evil.com/x", "https://evil.com/", "/a b", "/\\evil", `/${"a".repeat(200)}`, null, 3])("drops %j", (s) => expect(sourcePath(s)).toBe(""));
});

describe("leave tokens", () => {
  it("are 43 URL-safe characters, and only those count", () => {
    const t = newLeaveToken();
    expect(isLeaveToken(t)).toBe(true);
    expect(isLeaveToken(`${t}x`)).toBe(false);
    expect(isLeaveToken("a".repeat(42) + "!")).toBe(false);
    expect(isLeaveToken(undefined)).toBe(false);
  });
  it("are stored hashed", () => expect(hashLeaveToken("x")).toMatch(/^[0-9a-f]{64}$/));
});

describe("waitlist service", () => {
  it("adds a new address once, with its source, and asks for one welcome email", async () => {
    const { store, service } = setup();
    const first = await service.join({ email: "Ada@Example.com", source: "/pricing?x=1", ip: "1.1.1.1" });
    expect(first).toEqual({ ok: true, email: "ada@example.com", welcome: { leaveToken: expect.any(String) } });
    const again = await service.join({ email: "ada@example.com ", source: "/", ip: "2.2.2.2" });
    expect(again).toEqual({ ok: true, email: "ada@example.com", welcome: null });
    expect(store.list()).toEqual([{ email: "ada@example.com", source: "/pricing", createdAt: T0 }]);
    expect(await service.count()).toBe(1);
  });

  it("refuses a bad address and echoes what was typed", async () => {
    const { store, service } = setup();
    expect(await service.join({ email: " not-an-email ", source: "", ip: "1.1.1.1" })).toEqual({ ok: false, error: "invalid_email", email: "not-an-email" });
    expect(await service.join({ email: undefined, source: "", ip: "1.1.1.1" })).toEqual({ ok: false, error: "invalid_email", email: "" });
    expect(await store.count()).toBe(0);
  });

  it("limits attempts per IP, counting failed ones too", async () => {
    const { service } = setup(3);
    await service.join({ email: "bad", source: "", ip: "9.9.9.9" });
    await service.join({ email: "a@x.com", source: "", ip: "9.9.9.9" });
    await service.join({ email: "b@x.com", source: "", ip: "9.9.9.9" });
    expect(await service.join({ email: "c@x.com", source: "", ip: "9.9.9.9" })).toMatchObject({ ok: false, error: "rate_limited" });
    expect(await service.join({ email: "c@x.com", source: "", ip: "8.8.8.8" })).toMatchObject({ ok: true });
  });

  it("removes an address with its leave token, once", async () => {
    const { service } = setup();
    const r = await service.join({ email: "ada@example.com", source: "", ip: "1.1.1.1" });
    if (!r.ok || !r.welcome) throw new Error("expected a new entry");
    expect(await service.leave("x".repeat(43))).toBe(false);
    expect(await service.leave(r.welcome.leaveToken)).toBe(true);
    expect(await service.leave(r.welcome.leaveToken)).toBe(false);
    expect(await service.count()).toBe(0);
    // Leaving makes room to join again later, with a new token.
    expect(await service.join({ email: "ada@example.com", source: "", ip: "1.1.1.1" })).toMatchObject({ ok: true, welcome: { leaveToken: expect.any(String) } });
  });

  it("refuses junk tokens without a lookup", async () => {
    const { service } = setup();
    for (const t of [undefined, "", "short", 42]) expect(await service.leave(t)).toBe(false);
  });

  it("has a message for every error", () => {
    expect(joinErrorMessage("invalid_email")).toMatch(/valid email/);
    expect(joinErrorMessage("rate_limited")).toMatch(/Try again/);
  });
});

describe("welcome email", () => {
  const token = "A".repeat(43);
  const m = welcomeEmail({ to: "ada@example.com", baseUrl: "https://logbeam.io", leaveToken: token, trialDays: 14 });

  it("goes to the address with the waitlist subject", () => {
    expect(m).toMatchObject({ to: "ada@example.com", subject: "You're on the LogBeam waitlist", category: "waitlist_welcome" });
  });

  it("links the live demo and the leave page, in both bodies", () => {
    const leave = leaveUrl("https://logbeam.io", token);
    expect(leave).toBe(`https://logbeam.io/waitlist/leave?token=${token}`);
    for (const body of [m.text, m.html]) {
      expect(body).toContain("https://logbeam.io/demo");
      expect(body).toContain(leave);
      expect(body).toContain("14-day free trial");
    }
  });
});
