import { createMemoryMailer } from "@logbeam/mailer";
import { describe, expect, it } from "vitest";
import { createAuthNotifier, emailBaseUrl } from "./auth-emails";

const user = { id: "u1", email: "ana@example.com", emailVerifiedAt: null };

describe("auth emails", () => {
  it("sends a reset link to the user's address, pointing at this app", async () => {
    const mailer = createMemoryMailer();
    await createAuthNotifier({ mailer, baseUrl: "https://app.logbeam.io" }).passwordReset(user, "tok_123");
    const [m] = mailer.outbox;
    expect(m).toMatchObject({ to: "ana@example.com", subject: "Reset your LogBeam password", category: "password_reset" });
    expect(m!.text).toContain("https://app.logbeam.io/reset-password?token=tok_123");
    expect(m!.text).toMatch(/1 hour/);
  });

  it("shows the LogBeam mark, served by this app", async () => {
    const mailer = createMemoryMailer();
    const notifier = createAuthNotifier({ mailer, baseUrl: "https://app.logbeam.io" });
    await notifier.passwordReset(user, "t");
    await notifier.emailVerification(user, "t");
    for (const m of mailer.outbox) expect(m.html).toContain('src="https://app.logbeam.io/brand/email-mark.png"');
  });

  it("sends a verification link", async () => {
    const mailer = createMemoryMailer();
    await createAuthNotifier({ mailer, baseUrl: "https://app.logbeam.io", replyTo: "support@logbeam.io" }).emailVerification(user, "tok_456");
    const [m] = mailer.outbox;
    expect(m).toMatchObject({ to: "ana@example.com", subject: "Confirm your email for LogBeam", category: "email_verification", replyTo: "support@logbeam.io" });
    expect(m!.text).toContain("https://app.logbeam.io/verify-email?token=tok_456");
  });

  it("URL-encodes the token", async () => {
    const mailer = createMemoryMailer();
    await createAuthNotifier({ mailer, baseUrl: "https://app.logbeam.io" }).passwordReset(user, "a+b/c");
    expect(mailer.outbox[0]!.text).toContain("token=a%2Bb%2Fc");
  });

  it("throws when the mailer could not send, so the auth flow can report it", async () => {
    const mailer = createMemoryMailer({ fail: "unavailable" });
    await expect(createAuthNotifier({ mailer, baseUrl: "https://app.logbeam.io" }).passwordReset(user, "t")).rejects.toThrow(/unavailable/);
  });
});

describe("emailBaseUrl", () => {
  it("uses LOGBEAM_APP_URL without a trailing slash", () => {
    expect(emailBaseUrl({ LOGBEAM_APP_URL: "https://app.logbeam.io/" })).toBe("https://app.logbeam.io");
  });
  it("falls back to localhost in development", () => {
    expect(emailBaseUrl({ NODE_ENV: "development" })).toBe("http://localhost:3000");
  });
  it("requires LOGBEAM_APP_URL in production, because links in emails cannot come from the request's Host header", () => {
    expect(() => emailBaseUrl({ NODE_ENV: "production" })).toThrow(/LOGBEAM_APP_URL/);
  });
});
