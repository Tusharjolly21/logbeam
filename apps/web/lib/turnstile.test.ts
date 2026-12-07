import { describe, expect, it, vi } from "vitest";
import { turnstileConfig, turnstileMessage, verifyTurnstile } from "./turnstile";

const answer = (status: number, body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("turnstileConfig", () => {
  it("is off without keys and needs both when on", () => {
    expect(turnstileConfig({})).toBeNull();
    expect(turnstileConfig({ TURNSTILE_SITE_KEY: "site", TURNSTILE_SECRET_KEY: "secret" })).toEqual({ siteKey: "site", secretKey: "secret" });
    expect(() => turnstileConfig({ TURNSTILE_SITE_KEY: "site" })).toThrow(/both/);
    expect(() => turnstileConfig({ TURNSTILE_SECRET_KEY: "secret" })).toThrow(/both/);
  });
});

describe("verifyTurnstile", () => {
  it("posts the secret, token and ip as a form and accepts a pass", async () => {
    const f = answer(200, { success: true });
    expect(await verifyTurnstile("tok", "203.0.113.9", "secret", f)).toEqual({ ok: true });
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const body = init.body as URLSearchParams;
    expect(Object.fromEntries(body)).toEqual({ secret: "secret", response: "tok", remoteip: "203.0.113.9" });
  });
  it("leaves out an unknown ip", async () => {
    const f = answer(200, { success: true });
    await verifyTurnstile("tok", "unknown", "secret", f);
    const [, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect((init.body as URLSearchParams).has("remoteip")).toBe(false);
  });
  it("refuses a missing or oversized token without calling Cloudflare", async () => {
    const f = answer(200, { success: true });
    expect(await verifyTurnstile("", "ip", "secret", f)).toEqual({ ok: false, reason: "missing" });
    expect(await verifyTurnstile("x".repeat(2049), "ip", "secret", f)).toEqual({ ok: false, reason: "missing" });
    expect(f).not.toHaveBeenCalled();
  });
  it("tells a rejected token from an outage, and fails closed on both", async () => {
    expect(await verifyTurnstile("t", "ip", "s", answer(200, { success: false, "error-codes": ["timeout-or-duplicate"] }))).toEqual({ ok: false, reason: "rejected" });
    expect(await verifyTurnstile("t", "ip", "s", answer(200, { success: false, "error-codes": ["internal-error"] }))).toEqual({ ok: false, reason: "unavailable" });
    expect(await verifyTurnstile("t", "ip", "s", answer(500, {}))).toEqual({ ok: false, reason: "unavailable" });
    const down = vi.fn(async () => { throw new TypeError("network"); }) as unknown as typeof fetch;
    expect(await verifyTurnstile("t", "ip", "s", down)).toEqual({ ok: false, reason: "unavailable" });
  });
  it("has a message for each failure", () => {
    expect(turnstileMessage("missing")).toMatch(/complete the check/);
    expect(turnstileMessage("unavailable")).toMatch(/Try again/);
  });
});
