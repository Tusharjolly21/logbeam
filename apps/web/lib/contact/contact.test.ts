import { createLimiter } from "@logbeam/auth";
import { createMemoryMailer } from "@logbeam/mailer";
import { describe, expect, it, vi } from "vitest";
import { CONTACT_TOPICS, looksAutomated, MAX_LINKS, MIN_FILL_MS, oneLine, parseContact } from "./core";
import { contactEmail } from "./email";
import { CONTACT_ERRORS, createContactService, type ContactInput } from "./service";

const NOW = new Date("2026-12-12T12:00:00Z");
const MESSAGE = "Hi! How do I move my Plausible history over before my trial starts?";

function input(over: Partial<ContactInput> = {}): ContactInput {
  return { name: "Ada", email: "Ada@Example.com", topic: "support", message: MESSAGE, honeypot: "", startedAt: NOW.getTime() - 60_000, ip: "203.0.113.7", ...over };
}

function setup(opts: { fail?: "rejected" | "unavailable"; max?: number } = {}) {
  const mailer = createMemoryMailer(opts.fail ? { fail: opts.fail } : {});
  const service = createContactService({ mailer, limiter: createLimiter(() => NOW.getTime(), opts.max ?? 5, 3_600_000), to: "support@logbeam.io", now: () => NOW });
  return { mailer, service };
}

describe("parseContact", () => {
  it("normalises the address, keeps line breaks in the message and falls back to 'other' for an unknown topic", () => {
    const r = parseContact({ name: "  Ada \n Lovelace ", email: " Ada@Example.com ", topic: "nope", message: "Line one\r\n\r\nLine two is here too." });
    expect(r).toEqual({ ok: true, value: { name: "Ada Lovelace", email: "ada@example.com", topic: "other", message: "Line one\n\nLine two is here too." } });
  });

  it("refuses a bad address, a too-short or too-long message, and link-stuffed text", () => {
    expect(parseContact({ name: "", email: "not-an-email", topic: "support", message: MESSAGE })).toMatchObject({ ok: false, field: "email" });
    expect(parseContact({ name: "", email: "a@b.co", topic: "support", message: "hi" })).toMatchObject({ ok: false, field: "message" });
    expect(parseContact({ name: "", email: "a@b.co", topic: "support", message: "x".repeat(5001) })).toMatchObject({ ok: false, field: "message" });
    const links = Array.from({ length: MAX_LINKS + 1 }, (_, i) => `https://spam${i}.example`).join(" ");
    expect(parseContact({ name: "", email: "a@b.co", topic: "support", message: `Great site! ${links}` })).toMatchObject({ ok: false, field: "message" });
  });

  it("never lets a line break or control character into a one-line field", () => {
    expect(oneLine("Ada\r\nBcc: evil@example.com\u0000", 100)).toBe("Ada Bcc: evil@example.com");
    expect(oneLine(42, 100)).toBe("");
  });
});

describe("looksAutomated", () => {
  const now = NOW.getTime();
  it("flags a filled hidden field, a missing start time and a send faster than a person can type", () => {
    expect(looksAutomated({ honeypot: "https://seo.example", startedAt: now - 60_000, now })).toBe(true);
    expect(looksAutomated({ honeypot: "", startedAt: "", now })).toBe(true);
    expect(looksAutomated({ honeypot: "", startedAt: now - MIN_FILL_MS + 1, now })).toBe(true);
    expect(looksAutomated({ honeypot: "", startedAt: now - 2 * 86_400_000, now })).toBe(true);
  });

  it("lets a person through", () => {
    expect(looksAutomated({ honeypot: "", startedAt: String(now - 45_000), now })).toBe(false);
  });
});

describe("contactEmail", () => {
  it("goes to the support inbox with the sender in Reply-To and the topic in the subject", () => {
    const m = contactEmail({ name: "Ada", email: "ada@example.com", topic: "billing", message: "First paragraph.\n\nSecond <b>paragraph</b>." }, "support@logbeam.io", NOW);
    expect(m).toMatchObject({ to: "support@logbeam.io", replyTo: "ada@example.com", subject: "[Billing or a refund] Ada", category: "contact_form" });
    expect(m.text).toContain("First paragraph.");
    expect(m.text).toContain("Ada <ada@example.com>");
    expect(m.html).toContain("Second &lt;b&gt;paragraph&lt;/b&gt;.");
    expect(m.html).not.toContain("<b>paragraph");
  });

  it("names the sender by address when there is no name", () => {
    expect(contactEmail({ name: "", email: "ada@example.com", topic: "other", message: MESSAGE }, "support@logbeam.io", NOW).subject).toBe("[Something else] ada@example.com");
  });
});

describe("contact service", () => {
  it("emails one message to the support inbox and nothing to the sender", async () => {
    const { mailer, service } = setup();
    expect(await service.send(input())).toEqual({ ok: true });
    expect(mailer.outbox.map((m) => m.to)).toEqual(["support@logbeam.io"]);
    expect(mailer.outbox[0]!.replyTo).toBe("ada@example.com");
  });

  it("answers a bot as if it worked, but sends nothing", async () => {
    const { mailer, service } = setup();
    expect(await service.send(input({ honeypot: "Buy links" }))).toEqual({ ok: true });
    expect(await service.send(input({ startedAt: NOW.getTime() - 500 }))).toEqual({ ok: true });
    expect(mailer.outbox).toHaveLength(0);
  });

  it("returns the field to fix and does not count a mistyped form against the limit", async () => {
    const { mailer, service } = setup({ max: 1 });
    expect(await service.send(input({ email: "nope" }))).toMatchObject({ ok: false, error: "invalid", field: "email" });
    expect(await service.send(input())).toEqual({ ok: true });
    expect(mailer.outbox).toHaveLength(1);
  });

  it("stops one network after the hourly limit", async () => {
    const { mailer, service } = setup({ max: 2 });
    await service.send(input());
    await service.send(input());
    expect(await service.send(input())).toEqual({ ok: false, error: "rate_limited", message: CONTACT_ERRORS.rate_limited });
    expect(await service.send(input({ ip: "198.51.100.1" }))).toEqual({ ok: true });
    expect(mailer.outbox).toHaveLength(3);
  });

  it("says so when the mailer fails, without showing the provider's error", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { service } = setup({ fail: "unavailable" });
    expect(await service.send(input())).toEqual({ ok: false, error: "unavailable", message: CONTACT_ERRORS.unavailable });
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("offers a topic for billing and refunds", () => {
    expect(CONTACT_TOPICS.map((t) => t.id)).toContain("billing");
  });
});
