import { createLimiter } from "@logbeam/auth";
import { describe, expect, it } from "vitest";
import { confirmationEmail, forRecipient } from "./emails";
import { createMemoryAlertRecipientStore } from "./memory-store";
import { addErrorMessage, alertAudience, createAlertRecipientService, type AlertRecipientServiceDeps } from "./service";
import { hashConfirmToken, isRecipientToken } from "./tokens";
import { CONFIRM_TTL_MS, MAX_EXTRA_RECIPIENTS, RESEND_COOLDOWN_MS, recipientState } from "./types";
import { slotsLeft, toRecipientRow } from "./view";

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const T0 = new Date("2026-12-12T10:00:00Z");

function setup(over: Partial<AlertRecipientServiceDeps> = {}) {
  let t = T0.getTime();
  let n = 0;
  const store = createMemoryAlertRecipientStore();
  const service = createAlertRecipientService({
    store,
    siteLimiter: createLimiter(() => t, 20, DAY),
    addressLimiter: createLimiter(() => t, 3, DAY),
    now: () => new Date(t),
    newToken: () => `tok${String(++n).padStart(40, "0")}`,
    ...over,
  });
  const add = (email: unknown, siteId = "s1", adminEmails: string[] = ["owner@acme.com"]) => service.add({ siteId, email, addedBy: "u1", adminEmails });
  return { store, service, add, advance: (ms: number) => (t += ms) };
}

describe("adding an address", () => {
  it("stores it lower-cased, waiting, with a confirmation token kept only as a hash", async () => {
    const { service, add } = setup();
    const r = await add("  Dev@Agency.COM ");
    if (!r.ok) throw new Error(r.error);
    expect(r.send.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(r.send.recipient).toMatchObject({ siteId: "s1", email: "dev@agency.com", addedBy: "u1", confirmedAt: null, stoppedAt: null });
    expect(r.send.recipient.confirmTokenHash).toBe(hashConfirmToken(r.send.token));
    expect(r.send.recipient.confirmTokenHash).not.toContain(r.send.token);
    expect(r.send.recipient.stopToken).not.toBe(r.send.token);
    expect((await service.list("s1")).map((x) => x.email)).toEqual(["dev@agency.com"]);
    // Nothing goes to it until it confirms.
    expect(await service.active("s1")).toEqual([]);
  });

  it("refuses a bad address, an owner or admin, and a duplicate", async () => {
    const { add } = setup();
    expect(await add("not-an-email")).toEqual({ ok: false, error: "invalid_email" });
    expect(await add(undefined)).toEqual({ ok: false, error: "invalid_email" });
    expect(await add("OWNER@acme.com")).toEqual({ ok: false, error: "already_admin" });
    expect((await add("dev@agency.com")).ok).toBe(true);
    expect(await add("DEV@agency.com")).toEqual({ ok: false, error: "exists" });
    // Another site may add the same person.
    expect((await add("dev@agency.com", "s2")).ok).toBe(true);
  });

  it(`caps a site at ${MAX_EXTRA_RECIPIENTS} addresses, counting turned-off ones`, async () => {
    const { add, service } = setup({ siteLimiter: createLimiter(Date.now, 100, DAY) });
    for (let i = 0; i < MAX_EXTRA_RECIPIENTS; i++) expect((await add(`p${i}@x.com`)).ok).toBe(true);
    expect(await add("one-more@x.com")).toEqual({ ok: false, error: "limit" });
    const first = (await service.list("s1"))[0]!;
    await service.stop(first.stopToken);
    expect(await add("one-more@x.com")).toEqual({ ok: false, error: "limit" });
    await service.remove("s1", first.id);
    expect((await add("one-more@x.com")).ok).toBe(true);
  });

  it("limits confirmation emails per site and per address, so the list cannot be used to spam", async () => {
    const perSite = setup({ siteLimiter: createLimiter(() => T0.getTime(), 2, DAY) });
    expect((await perSite.add("a@x.com")).ok).toBe(true);
    expect((await perSite.add("b@x.com")).ok).toBe(true);
    expect(await perSite.add("c@x.com")).toEqual({ ok: false, error: "rate_limited" });

    // One person added, removed and added again by many sites still gets at most 3 emails a day.
    const perAddress = setup();
    for (const site of ["s1", "s2", "s3"]) expect((await perAddress.add("target@x.com", site)).ok).toBe(true);
    expect(await perAddress.add("target@x.com", "s4")).toEqual({ ok: false, error: "rate_limited" });
    perAddress.advance(DAY + MIN);
    expect((await perAddress.add("target@x.com", "s4")).ok).toBe(true);
  });

  it("does not spend the budget on a refused add", async () => {
    const { add } = setup({ addressLimiter: createLimiter(() => T0.getTime(), 1, DAY) });
    expect((await add("bad")).ok).toBe(false);
    expect(await add("owner@acme.com")).toEqual({ ok: false, error: "already_admin" });
    expect((await add("dev@agency.com")).ok).toBe(true);
  });
});

describe("sending the link again", () => {
  it("waits 10 minutes, then sends a fresh link that replaces the old one", async () => {
    const { service, add, advance } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    const id = r.send.recipient.id;
    expect(await service.resend("s1", id)).toEqual({ ok: false, error: "too_soon" });
    advance(RESEND_COOLDOWN_MS);
    const again = await service.resend("s1", id);
    if (!again.ok) throw new Error(again.error);
    expect(again.send.token).not.toBe(r.send.token);
    expect((await service.lookupConfirm(r.send.token)).state).toBe("invalid");
    expect((await service.lookupConfirm(again.send.token)).state).toBe("waiting");
  });

  it("revives an expired link, but not a confirmed or turned-off address, nor another site's", async () => {
    const { service, add, advance } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    advance(CONFIRM_TTL_MS + MIN);
    expect((await service.lookupConfirm(r.send.token)).state).toBe("expired");
    expect(await service.resend("s2", r.send.recipient.id)).toEqual({ ok: false, error: "not_found" });
    const again = await service.resend("s1", r.send.recipient.id);
    if (!again.ok) throw new Error(again.error);
    await service.confirm(again.send.token);
    advance(RESEND_COOLDOWN_MS);
    expect(await service.resend("s1", r.send.recipient.id)).toEqual({ ok: false, error: "not_waiting" });
  });
});

describe("confirming", () => {
  it("only the button confirms: looking at the link changes nothing", async () => {
    const { service, add } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    expect((await service.lookupConfirm(r.send.token)).state).toBe("waiting");
    expect(await service.active("s1")).toEqual([]);
    expect((await service.confirm(r.send.token)).state).toBe("active");
    expect(await service.active("s1")).toEqual([{ email: "dev@agency.com", stopToken: r.send.recipient.stopToken }]);
    // A second press is fine.
    expect((await service.confirm(r.send.token)).state).toBe("active");
  });

  it("refuses a malformed, unknown or expired link", async () => {
    const { service, add, advance } = setup();
    expect((await service.confirm("short")).state).toBe("invalid");
    expect((await service.confirm("x".repeat(43))).state).toBe("invalid");
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    advance(CONFIRM_TTL_MS + MIN);
    expect((await service.confirm(r.send.token)).state).toBe("expired");
    expect(await service.active("s1")).toEqual([]);
  });

  it("saying no turns the address off for good: the link cannot be sent again", async () => {
    const { service, add, advance } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    expect((await service.decline(r.send.token)).state).toBe("stopped");
    expect((await service.confirm(r.send.token)).state).toBe("stopped");
    advance(RESEND_COOLDOWN_MS);
    expect(await service.resend("s1", r.send.recipient.id)).toEqual({ ok: false, error: "not_waiting" });
    expect(await add("dev@agency.com")).toEqual({ ok: false, error: "exists" });
  });
});

describe("stopping alerts", () => {
  it("the stop link turns a confirmed address off, and saying so twice is fine", async () => {
    const { service, add } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    await service.confirm(r.send.token);
    expect(await service.lookupStop(r.send.recipient.stopToken)).toMatchObject({ email: "dev@agency.com", stoppedAt: null });
    expect((await service.stop(r.send.recipient.stopToken))?.stoppedAt).toEqual(T0);
    expect((await service.stop(r.send.recipient.stopToken))?.stoppedAt).toEqual(T0);
    expect(await service.active("s1")).toEqual([]);
    expect(await service.stop("nope")).toBeNull();
    expect(await service.lookupStop("y".repeat(43))).toBeNull();
  });

  it("removing only works on the site's own addresses", async () => {
    const { service, add } = setup();
    const r = await add("dev@agency.com");
    if (!r.ok) throw new Error(r.error);
    expect(await service.remove("s2", r.send.recipient.id)).toBe(false);
    expect(await service.remove("s1", r.send.recipient.id)).toBe(true);
    expect(await service.remove("s1", r.send.recipient.id)).toBe(false);
  });
});

describe("alertAudience", () => {
  it("puts owners and admins first, without a stop link, and drops extras who are already covered", () => {
    expect(
      alertAudience(["Ana@acme.com", "bo@acme.com"], [
        { email: "ana@acme.com", stopToken: "t1" },
        { email: "dev@agency.com", stopToken: "t2" },
        { email: "dev@agency.com", stopToken: "t3" },
      ]),
    ).toEqual([
      { email: "Ana@acme.com", stopToken: null },
      { email: "bo@acme.com", stopToken: null },
      { email: "dev@agency.com", stopToken: "t2" },
    ]);
    expect(alertAudience([], [])).toEqual([]);
  });
});

describe("emails", () => {
  it("the confirmation says who added the address, that ignoring it is enough, and links to the page that asks", () => {
    const m = confirmationEmail({ to: "dev@agency.com", token: "abc_123", site: { domain: "acme.com" }, addedBy: "Ana (ana@acme.com)", baseUrl: "https://logbeam.io" });
    expect(m.subject).toBe("Confirm alert emails for acme.com");
    expect(m.category).toBe("alert_recipient_confirm");
    expect(m.text).toContain("Ana (ana@acme.com) added dev@agency.com to the alert emails for acme.com");
    expect(m.text).toContain("Nothing is sent until you confirm.");
    expect(m.text).toContain("ignore this email");
    expect(m.text).toContain("https://logbeam.io/alert-emails/confirm?token=abc_123");
    expect(confirmationEmail({ to: "a@b.co", token: "t", site: { domain: "acme.com" }, addedBy: null, baseUrl: "http://x" }).text).toContain("Someone on the site's team added");
  });

  it("an extra address's alert carries its stop link, and the one-click header only on https", () => {
    const content = { heading: "Traffic spike", paragraphs: ["Hi"], footnote: "At most once." };
    expect(forRecipient(content, { stopToken: null }, { domain: "acme.com" }, "https://logbeam.io")).toEqual({ content });
    const extra = forRecipient(content, { stopToken: "stop_1" }, { domain: "acme.com" }, "https://logbeam.io");
    expect(extra.content.footnote).toBe("At most once. You get this because you confirmed alert emails for acme.com.");
    expect(extra.content.links).toEqual([{ label: "Stop alerts about acme.com", url: "https://logbeam.io/alert-emails/stop?token=stop_1" }]);
    expect(extra.unsubscribeUrl).toBe("https://logbeam.io/api/alert-emails/stop?token=stop_1");
    expect(forRecipient(content, { stopToken: "stop_1" }, { domain: "acme.com" }, "http://localhost:3000").unsubscribeUrl).toBeUndefined();
  });
});

describe("rows on the settings screen", () => {
  const base = { id: "r1", siteId: "s1", email: "dev@agency.com", addedBy: null, confirmTokenHash: "h", stopToken: "s", createdAt: T0, confirmSentAt: T0, confirmedAt: null, stoppedAt: null };
  const when = (d: Date) => d.toISOString().slice(11, 16);

  it("names each state and offers a new link only when one can go", () => {
    expect(toRecipientRow(base, new Date(T0.getTime() + MIN), when)).toMatchObject({ state: "waiting", status: "Waiting", canResend: false });
    expect(toRecipientRow(base, new Date(T0.getTime() + RESEND_COOLDOWN_MS), when)).toMatchObject({ state: "waiting", canResend: true });
    expect(toRecipientRow(base, new Date(T0.getTime() + CONFIRM_TTL_MS + MIN), when)).toMatchObject({ state: "expired", status: "Link expired", canResend: true });
    const active = toRecipientRow({ ...base, confirmedAt: T0 }, T0, when);
    expect(active).toMatchObject({ state: "active", status: "Getting alerts", canResend: false });
    expect(active.detail).toContain("Confirmed 10:00");
    expect(toRecipientRow({ ...base, confirmedAt: T0, stoppedAt: T0 }, T0, when)).toMatchObject({ state: "stopped", status: "Turned off" });
    expect(Object.keys(active)).not.toContain("stopToken");
  });

  it("says how many places are left", () => {
    expect(slotsLeft(3)).toBe(`7 of ${MAX_EXTRA_RECIPIENTS} places left. They confirm by email before getting anything.`);
    expect(slotsLeft(MAX_EXTRA_RECIPIENTS)).toBe(`All ${MAX_EXTRA_RECIPIENTS} places are used. Remove one to add another.`);
  });
});

describe("tokens", () => {
  it("only 43 URL-safe characters look like a token", () => {
    expect(isRecipientToken("a".repeat(43))).toBe(true);
    expect(isRecipientToken("a".repeat(42))).toBe(false);
    expect(isRecipientToken(`${"a".repeat(42)}'`)).toBe(false);
    expect(isRecipientToken(null)).toBe(false);
  });

  it("recipientState checks turned off before confirmed", () => {
    expect(recipientState({ confirmSentAt: T0, confirmedAt: T0, stoppedAt: T0 }, T0)).toBe("stopped");
  });

  it("has a message for every refusal", () => {
    for (const e of ["invalid_email", "already_admin", "exists", "limit", "rate_limited"] as const) expect(addErrorMessage(e)).toBeTruthy();
  });
});
