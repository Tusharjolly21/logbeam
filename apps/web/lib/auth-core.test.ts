import { describe, expect, it } from "vitest";
import { afterEach, vi } from "vitest";
import { authErrorMessage, clientIp, createAuthFromEnv, rateLimitClient, signupEnabled } from "./auth-core";

const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

describe("auth-core", () => {
  it("needs a database unless in demo mode", () => {
    expect(() => createAuthFromEnv({})).toThrow(/DATABASE_URL/);
    expect(createAuthFromEnv({ LOGBEAM_DEMO_DATA: "1" }).persistent).toBe(false);
    expect(createAuthFromEnv({ DATABASE_URL: "postgres://u:p@localhost:1/db" }).persistent).toBe(true);
  });

  it("runs sign-up and sign-in on the demo store", async () => {
    const { service } = createAuthFromEnv({ LOGBEAM_DEMO_DATA: "1" });
    const up = await service.signUp("me@example.com", "long enough password");
    expect(up.ok).toBe(true);
    const bad = await service.signIn("me@example.com", "nope", "ip");
    expect(bad).toEqual({ ok: false, error: "invalid_credentials" });
    expect(authErrorMessage("invalid_credentials")).toBe("Wrong email or password.");
  });

  it("keeps sign-up closed by default", () => {
    expect(signupEnabled({})).toBe(false);
    expect(signupEnabled({ LOGBEAM_ALLOW_SIGNUP: "1" })).toBe(true);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("believes no address header on a plain Node server, since any client can send one", () => {
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4" }), {})).toBe("unknown");
    expect(clientIp(headers({ "cf-connecting-ip": "5.6.7.8" }), {})).toBe("unknown");
    expect(rateLimitClient(headers({ "cf-connecting-ip": "5.6.7.8" }), {})).toBeNull();
  });

  it("reads cf-connecting-ip on Cloudflare Workers, where Cloudflare writes it", () => {
    vi.stubGlobal("navigator", { userAgent: "Cloudflare-Workers" });
    expect(clientIp(headers({ "cf-connecting-ip": "5.6.7.8", "x-forwarded-for": "1.2.3.4" }), {})).toBe("5.6.7.8");
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4" }), {})).toBe("unknown");
  });

  it("follows LOGBEAM_TRUST_PROXY on a self-hosted server", () => {
    expect(clientIp(headers({ "cf-connecting-ip": "5.6.7.8" }), { LOGBEAM_TRUST_PROXY: "cloudflare" })).toBe("5.6.7.8");
    // Behind nginx: the client may send its own x-forwarded-for; the proxy's entry is the last one.
    expect(clientIp(headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "cf-connecting-ip": "6.6.6.6" }), { LOGBEAM_TRUST_PROXY: "1" })).toBe("1.2.3.4");
    expect(clientIp(headers({ "x-real-ip": "1.2.3.4" }), { LOGBEAM_TRUST_PROXY: "1" })).toBe("1.2.3.4");
  });

  it("groups IPv6 clients by their /64 network for rate limits", () => {
    const trust = { LOGBEAM_TRUST_PROXY: "cloudflare" };
    expect(rateLimitClient(headers({ "cf-connecting-ip": "2401:db8:1:2:aaaa::1" }), trust)).toBe(rateLimitClient(headers({ "cf-connecting-ip": "2401:db8:1:2:bbbb::9" }), trust));
    expect(rateLimitClient(headers({ "cf-connecting-ip": "2401:db8:1:2::1" }), trust)).toBe("2401:db8:1:2::/64");
    expect(rateLimitClient(headers({ "cf-connecting-ip": "5.6.7.8" }), trust)).toBe("5.6.7.8");
  });
});

describe("auth error messages", () => {
  it("has a message for the email flows", () => {
    expect(authErrorMessage("invalid_token")).toMatch(/expired|used/);
    expect(authErrorMessage("email_unavailable")).toMatch(/email/i);
    expect(authErrorMessage("already_verified")).toMatch(/verified/i);
  });
});
