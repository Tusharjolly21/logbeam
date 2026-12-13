import { describe, expect, it } from "vitest";
import { createAuthService, createLimiter, createMemoryStore, type AuthNotifier, type User } from "./index";

const PW = "correct horse battery";
const NEW_PW = "a brand new passphrase";

function setup() {
  let t = new Date("2026-12-07T10:00:00Z").getTime();
  const store = createMemoryStore();
  const sent: { kind: "reset" | "verify"; user: User; token: string }[] = [];
  const notifier: AuthNotifier = {
    async passwordReset(user, token) { sent.push({ kind: "reset", user, token }); },
    async emailVerification(user, token) { sent.push({ kind: "verify", user, token }); },
  };
  const service = createAuthService({ store, notifier, now: () => new Date(t), limiter: createLimiter(() => t), requestLimiter: createLimiter(() => t, 3, 60 * 60 * 1000) });
  const signUp = async (email = "ana@example.com") => {
    const r = await service.signUp(email, PW);
    if (!r.ok) throw new Error(r.error);
    return r.value;
  };
  return { store, service, sent, signUp, advance: (ms: number) => void (t += ms) };
}

const HOUR = 60 * 60 * 1000;

describe("password reset", () => {
  it("emails a reset link to an existing account", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ANA@example.com", "ip");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: "reset", user: { email: "ana@example.com" } });
    expect(sent[0]!.token.length).toBeGreaterThanOrEqual(40);
  });

  it("sends nothing for an unknown email and still reports success", async () => {
    const { service, sent } = setup();
    expect(await service.requestPasswordReset("ghost@example.com", "ip")).toEqual({ ok: true, value: undefined });
    expect(sent).toHaveLength(0);
  });

  it("stores only a hash of the reset token", async () => {
    const { store, service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    expect(await store.consumeAuthToken(sent[0]!.token, "password_reset", new Date("2026-12-07T10:00:00Z"))).toBeNull();
  });

  it("limits reset emails per address so the form cannot be used to flood an inbox", async () => {
    const { service, sent, signUp, advance } = setup();
    await signUp();
    for (let i = 0; i < 5; i++) await service.requestPasswordReset("ana@example.com", `ip${i}`);
    expect(sent).toHaveLength(3);
    advance(HOUR + 1);
    await service.requestPasswordReset("ana@example.com", "ip");
    expect(sent).toHaveLength(4);
  });

  it("does not spend the address's resets on requests the client's limit refuses", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    // Someone uses up their own client allowance on made-up addresses, then asks for ana's.
    for (let i = 0; i < 5; i++) await service.requestPasswordReset(`ghost${i}@example.com`, "attacker");
    for (let i = 0; i < 3; i++) expect(await service.requestPasswordReset("ana@example.com", "attacker")).toEqual({ ok: false, error: "rate_limited" });
    expect(sent).toHaveLength(0);
    // Ana's own request still goes out.
    expect(await service.requestPasswordReset("ana@example.com", "ana-home")).toEqual({ ok: true, value: undefined });
    expect(sent).toHaveLength(1);
  });

  it("works without a known client, limited per address", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    for (let i = 0; i < 5; i++) await service.requestPasswordReset("ana@example.com", null);
    expect(sent).toHaveLength(3);
  });

  it("sets the new password, signs out every session and signs in afresh", async () => {
    const { service, sent, signUp } = setup();
    const { token: oldSession } = await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    const r = await service.resetPassword(sent[0]!.token, NEW_PW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(await service.resolveSession(oldSession)).toBeNull();
    expect((await service.resolveSession(r.value.token))?.user.email).toBe("ana@example.com");
    expect((await service.signIn("ana@example.com", PW, "ip")).ok).toBe(false);
    expect((await service.signIn("ana@example.com", NEW_PW, "ip")).ok).toBe(true);
  });

  it("marks the email verified, since the user just proved they read it", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    const r = await service.resetPassword(sent.find((s) => s.kind === "reset")!.token, NEW_PW);
    if (!r.ok) throw new Error(r.error);
    expect(r.value.user.emailVerifiedAt).not.toBeNull();
  });

  it("accepts a link only once", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    expect((await service.resetPassword(sent[0]!.token, NEW_PW)).ok).toBe(true);
    expect(await service.resetPassword(sent[0]!.token, "yet another passphrase")).toEqual({ ok: false, error: "invalid_token" });
  });

  it("invalidates every other outstanding reset link once one is used", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    await service.requestPasswordReset("ana@example.com", "ip");
    expect((await service.resetPassword(sent[1]!.token, NEW_PW)).ok).toBe(true);
    expect(await service.resetPassword(sent[0]!.token, NEW_PW)).toEqual({ ok: false, error: "invalid_token" });
  });

  it("rejects an expired link", async () => {
    const { service, sent, signUp, advance } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    advance(HOUR + 1);
    expect(await service.resetPassword(sent[0]!.token, NEW_PW)).toEqual({ ok: false, error: "invalid_token" });
  });

  it("keeps the link usable when the new password is too weak", async () => {
    const { service, sent, signUp } = setup();
    await signUp();
    await service.requestPasswordReset("ana@example.com", "ip");
    expect(await service.resetPassword(sent[0]!.token, "short")).toEqual({ ok: false, error: "weak_password" });
    expect((await service.resetPassword(sent[0]!.token, NEW_PW)).ok).toBe(true);
  });

  it("does not accept a verification token as a reset token", async () => {
    const { service, sent, signUp } = setup();
    const { user } = await signUp();
    await service.sendEmailVerification(user.id);
    expect(await service.resetPassword(sent[0]!.token, NEW_PW)).toEqual({ ok: false, error: "invalid_token" });
  });
});

describe("email verification", () => {
  it("new accounts start unverified", async () => {
    const { signUp } = setup();
    expect((await signUp()).user.emailVerifiedAt).toBeNull();
  });

  it("emails a link and marks the address verified when it is opened", async () => {
    const { service, sent, signUp } = setup();
    const { user, token: session } = await signUp();
    expect(await service.sendEmailVerification(user.id)).toEqual({ ok: true, value: undefined });
    expect(sent[0]).toMatchObject({ kind: "verify", user: { id: user.id } });
    expect(await service.verifyEmail(sent[0]!.token)).toEqual({ ok: true, value: undefined });
    expect((await service.resolveSession(session))?.user.emailVerifiedAt).toEqual(new Date("2026-12-07T10:00:00Z"));
  });

  it("does not send to an address that is already verified", async () => {
    const { service, sent, signUp } = setup();
    const { user } = await signUp();
    await service.sendEmailVerification(user.id);
    await service.verifyEmail(sent[0]!.token);
    expect(await service.sendEmailVerification(user.id)).toEqual({ ok: false, error: "already_verified" });
    expect(sent).toHaveLength(1);
  });

  it("limits resends per account", async () => {
    const { service, sent, signUp } = setup();
    const { user } = await signUp();
    for (let i = 0; i < 3; i++) expect((await service.sendEmailVerification(user.id)).ok).toBe(true);
    expect(await service.sendEmailVerification(user.id)).toEqual({ ok: false, error: "rate_limited" });
    expect(sent).toHaveLength(3);
  });

  it("verification links last a day and work once", async () => {
    const { service, sent, signUp, advance } = setup();
    const { user } = await signUp();
    await service.sendEmailVerification(user.id);
    await service.sendEmailVerification(user.id);
    expect((await service.verifyEmail(sent[1]!.token)).ok).toBe(true);
    expect(await service.verifyEmail(sent[1]!.token)).toEqual({ ok: false, error: "invalid_token" });
    advance(25 * HOUR);
    expect(await service.verifyEmail(sent[0]!.token)).toEqual({ ok: false, error: "invalid_token" });
  });

  it("rejects garbage tokens", async () => {
    const { service } = setup();
    expect(await service.verifyEmail("")).toEqual({ ok: false, error: "invalid_token" });
    expect(await service.verifyEmail("not-a-token")).toEqual({ ok: false, error: "invalid_token" });
  });
});

describe("without a notifier", () => {
  it("reports that email is unavailable instead of pretending to send", async () => {
    const store = createMemoryStore();
    const service = createAuthService({ store });
    const up = await service.signUp("ana@example.com", PW);
    if (!up.ok) throw new Error(up.error);
    expect(await service.sendEmailVerification(up.value.user.id)).toEqual({ ok: false, error: "email_unavailable" });
  });
});
