import { describe, expect, it, vi } from "vitest";
import { createConsoleMailer, createMemoryMailer, createResendMailer, createSmtpMailer, validateMessage, type EmailMessage } from "./index";

const msg: EmailMessage = {
  to: "ana@example.com",
  subject: "Reset your password",
  text: "Open https://app.logbeam.io/reset/abc",
  html: "<p>Open the link</p>",
  category: "password_reset",
};

describe("validateMessage", () => {
  it("accepts a well-formed message", () => {
    expect(validateMessage(msg)).toBeNull();
  });

  it.each([
    ["recipient without @", { to: "nobody" }],
    ["recipient with a line break (header injection)", { to: "ana@example.com\r\nBcc: x@evil.test" }],
    ["subject with a line break", { subject: "Hi\nBcc: x@evil.test" }],
    ["empty subject", { subject: "  " }],
    ["category with spaces", { category: "password reset" }],
    ["plain-http unsubscribe link", { unsubscribeUrl: "http://logbeam.io/unsubscribe?t=a" }],
    ["unsubscribe link that would close the header's <...>", { unsubscribeUrl: "https://logbeam.io/u?t=a>, <mailto:x@evil.test" }],
  ])("rejects a %s", (_name, patch) => {
    expect(validateMessage({ ...msg, ...patch })).toMatch(/.+/);
  });
});

describe("memory mailer", () => {
  it("records sent messages in its outbox", async () => {
    const mailer = createMemoryMailer();
    const r = await mailer.send(msg);
    expect(r).toEqual({ ok: true, id: "mem_1" });
    expect(mailer.outbox).toEqual([msg]);
  });

  it("refuses invalid messages without recording them", async () => {
    const mailer = createMemoryMailer();
    const r = await mailer.send({ ...msg, to: "bad" });
    expect(r).toMatchObject({ ok: false, error: "invalid_message" });
    expect(mailer.outbox).toHaveLength(0);
  });

  it("can be told to fail, to exercise callers' error paths", async () => {
    const mailer = createMemoryMailer({ fail: "unavailable" });
    expect(await mailer.send(msg)).toMatchObject({ ok: false, error: "unavailable" });
  });
});

describe("console mailer", () => {
  it("logs the recipient, subject and text body so links are visible in dev", async () => {
    const lines: string[] = [];
    const mailer = createConsoleMailer({ from: "LogBeam <hello@logbeam.io>", log: (l) => lines.push(l) });
    const r = await mailer.send(msg);
    expect(r.ok).toBe(true);
    const out = lines.join("\n");
    expect(out).toContain("ana@example.com");
    expect(out).toContain("Reset your password");
    expect(out).toContain("https://app.logbeam.io/reset/abc");
  });
});

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );
}

describe("resend mailer", () => {
  it("posts the message to the Resend API with the key, sender and idempotency key", async () => {
    const fetch = fakeFetch(200, { id: "re_123" });
    const mailer = createResendMailer({ apiKey: "re_secret", from: "LogBeam <hello@logbeam.io>", fetch });
    const r = await mailer.send({ ...msg, idempotencyKey: "reset/u1/abc", replyTo: "support@logbeam.io" });
    expect(r).toEqual({ ok: true, id: "re_123" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    const headers = new Headers(init!.headers);
    expect(headers.get("authorization")).toBe("Bearer re_secret");
    expect(headers.get("idempotency-key")).toBe("reset/u1/abc");
    expect(JSON.parse(String(init!.body))).toEqual({
      from: "LogBeam <hello@logbeam.io>",
      to: ["ana@example.com"],
      subject: "Reset your password",
      text: msg.text,
      html: msg.html,
      reply_to: "support@logbeam.io",
      tags: [{ name: "category", value: "password_reset" }],
    });
  });

  it.each([
    [429, "rate_limited"],
    [500, "unavailable"],
    [503, "unavailable"],
    [422, "rejected"],
    [403, "rejected"],
    [401, "rejected"],
  ] as const)("maps HTTP %i to %s", async (status, error) => {
    const mailer = createResendMailer({ apiKey: "k", from: "a@b.co", fetch: fakeFetch(status, { message: "nope" }) });
    expect(await mailer.send(msg)).toMatchObject({ ok: false, error });
  });

  it("reports a network failure as unavailable instead of throwing", async () => {
    const fetch = vi.fn(async () => { throw new TypeError("fetch failed"); });
    const mailer = createResendMailer({ apiKey: "k", from: "a@b.co", fetch });
    expect(await mailer.send(msg)).toMatchObject({ ok: false, error: "unavailable" });
  });

  it("never sends an invalid message", async () => {
    const fetch = fakeFetch(200, { id: "x" });
    const mailer = createResendMailer({ apiKey: "k", from: "a@b.co", fetch });
    expect(await mailer.send({ ...msg, subject: "a\nb" })).toMatchObject({ ok: false, error: "invalid_message" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("unsubscribe headers", () => {
  const url = "https://logbeam.io/api/unsubscribe?token=abc";

  it("asks Resend for one-click List-Unsubscribe headers", async () => {
    const fetch = vi.fn(async (_u: string | URL | Request, _i?: RequestInit) => new Response(JSON.stringify({ id: "re_1" }), { status: 200 }));
    await createResendMailer({ apiKey: "k", from: "a@b.co", fetch }).send({ ...msg, unsubscribeUrl: url });
    const body = JSON.parse(String(fetch.mock.calls[0]![1]!.body));
    expect(body.headers).toEqual({ "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  });

  it("sets them on SMTP too, next to the category, and leaves them out when there is no link", async () => {
    const sendMail = vi.fn(async (_m: Record<string, unknown>) => ({ messageId: "<1@smtp>" }));
    const mailer = createSmtpMailer({ url: "smtp://h", from: "a@b.co" }, () => ({ sendMail }));
    await mailer.send({ ...msg, unsubscribeUrl: url });
    expect(sendMail.mock.calls[0]![0].headers).toEqual({
      "X-LogBeam-Category": "password_reset",
      "List-Unsubscribe": `<${url}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    await mailer.send(msg);
    expect(sendMail.mock.calls[1]![0].headers).toEqual({ "X-LogBeam-Category": "password_reset" });
  });
});

describe("smtp mailer", () => {
  it("hands the message to the transport with the configured sender", async () => {
    const sendMail = vi.fn(async (_m: Record<string, unknown>) => ({ messageId: "<1@smtp>" }));
    const mailer = createSmtpMailer({ url: "smtp://u:p@mail.example.com:587", from: "LogBeam <hello@example.com>" }, () => ({ sendMail }));
    const r = await mailer.send(msg);
    expect(r).toEqual({ ok: true, id: "<1@smtp>" });
    expect(sendMail.mock.calls[0]![0]).toMatchObject({
      from: "LogBeam <hello@example.com>",
      to: "ana@example.com",
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
    });
  });

  it("maps a permanent SMTP rejection (5xx) to rejected and anything else to unavailable", async () => {
    const reject = createSmtpMailer({ url: "smtp://h", from: "a@b.co" }, () => ({
      sendMail: async () => { throw Object.assign(new Error("mailbox unavailable"), { responseCode: 550 }); },
    }));
    expect(await reject.send(msg)).toMatchObject({ ok: false, error: "rejected" });
    const down = createSmtpMailer({ url: "smtp://h", from: "a@b.co" }, () => ({
      sendMail: async () => { throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNECTION" }); },
    }));
    expect(await down.send(msg)).toMatchObject({ ok: false, error: "unavailable" });
  });
});
