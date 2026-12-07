import { describe, expect, it } from "vitest";
import { authErrorMessage, clientIp, createAuthFromEnv, signupEnabled } from "./auth-core";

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

  it("reads the client ip", () => {
    expect(clientIp(headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(headers({ "cf-connecting-ip": "5.6.7.8", "x-forwarded-for": "1.2.3.4" }))).toBe("5.6.7.8");
    expect(clientIp(headers({}))).toBe("unknown");
  });
});

describe("auth error messages", () => {
  it("has a message for the email flows", () => {
    expect(authErrorMessage("invalid_token")).toMatch(/expired|used/);
    expect(authErrorMessage("email_unavailable")).toMatch(/email/i);
    expect(authErrorMessage("already_verified")).toMatch(/verified/i);
  });
});
