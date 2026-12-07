import { describe, expect, it } from "vitest";
import { mailerFromEnv } from "./env";

describe("mailerFromEnv", () => {
  it("uses Resend when RESEND_API_KEY is set", () => {
    const r = mailerFromEnv({ RESEND_API_KEY: "re_x", MAIL_FROM: "LogBeam <hello@logbeam.io>" });
    expect(r.mailer.kind).toBe("resend");
    expect(r.delivers).toBe(true);
  });

  it("uses SMTP when SMTP_URL is set", () => {
    const r = mailerFromEnv({ SMTP_URL: "smtp://u:p@mail.example.com:587", MAIL_FROM: "a@example.com" });
    expect(r.mailer.kind).toBe("smtp");
    expect(r.delivers).toBe(true);
  });

  it("falls back to printing emails when no provider is configured", () => {
    const r = mailerFromEnv({});
    expect(r.mailer.kind).toBe("console");
    expect(r.delivers).toBe(false);
  });

  it("refuses two providers at once, so it is never unclear which one sends", () => {
    expect(() => mailerFromEnv({ RESEND_API_KEY: "re_x", SMTP_URL: "smtp://h", MAIL_FROM: "a@example.com" })).toThrow(/only one/);
  });

  it("requires MAIL_FROM with a real provider", () => {
    expect(() => mailerFromEnv({ RESEND_API_KEY: "re_x" })).toThrow(/MAIL_FROM/);
  });

  it("rejects a MAIL_FROM that is not an address", () => {
    expect(() => mailerFromEnv({ RESEND_API_KEY: "re_x", MAIL_FROM: "LogBeam" })).toThrow(/MAIL_FROM/);
  });

  it("rejects an SMTP_URL with the wrong scheme", () => {
    expect(() => mailerFromEnv({ SMTP_URL: "http://mail.example.com", MAIL_FROM: "a@example.com" })).toThrow(/SMTP_URL/);
  });

  it("passes MAIL_REPLY_TO through", () => {
    expect(mailerFromEnv({ MAIL_REPLY_TO: "support@logbeam.io" }).replyTo).toBe("support@logbeam.io");
  });
});
