import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "./password";
import type { AuthNotifier, AuthStore, AuthTokenPurpose, User, Workspace } from "./types";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthError =
  | "invalid_email"
  | "weak_password"
  | "email_taken"
  | "invalid_credentials"
  | "rate_limited"
  /** Reset or verification link that is unknown, used, expired or for another purpose. */
  | "invalid_token"
  | "already_verified"
  /** No notifier configured, or it could not hand the email over. */
  | "email_unavailable";
export type Result<T> = { ok: true; value: T } | { ok: false; error: AuthError };

/**
 * Counts attempts per key in a sliding window. The in-memory one below suits one long-lived server;
 * where requests are spread over many short-lived processes (Cloudflare Workers), use a shared one
 * such as createPostgresLimiter, or each process would get its own allowance.
 */
export interface Limiter {
  /** Returns true when this key may try again. Called before the password check. */
  allow(key: string): boolean | Promise<boolean>;
  fail(key: string): void | Promise<void>;
  reset(key: string): void | Promise<void>;
}

/** In-memory failed-attempt limiter: 5 failures per key per 15 minutes, per process. */
export function createLimiter(now: () => number = Date.now, max = 5, windowMs = 15 * 60 * 1000): Limiter {
  const fails = new Map<string, number[]>();
  const recent = (k: string) => (fails.get(k) ?? []).filter((t) => now() - t < windowMs);
  return {
    allow: (k) => recent(k).length < max,
    fail(k) { fails.set(k, [...recent(k), now()]); },
    reset(k) { fails.delete(k); },
  };
}

export interface AuthOptions {
  store: AuthStore;
  now?: () => Date;
  /** Failed sign-ins. */
  limiter?: Limiter;
  /** Emails a user can trigger (reset, verification): every request counts. Default 3 per address per hour. */
  requestLimiter?: Limiter;
  /** New accounts per client (the `limitKey` given to signUp): every attempt counts. Default 5 per hour. */
  signupLimiter?: Limiter;
  /** Sends reset and verification emails. Without it those flows answer email_unavailable. */
  notifier?: AuthNotifier;
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function createAuthService(opts: AuthOptions) {
  const { store } = opts;
  const now = opts.now ?? (() => new Date());
  const limiter = opts.limiter ?? createLimiter();
  const requestLimiter = opts.requestLimiter ?? createLimiter(() => now().getTime(), 3, 60 * 60 * 1000);
  const signupLimiter = opts.signupLimiter ?? createLimiter(() => now().getTime(), 5, 60 * 60 * 1000);
  const notifier = opts.notifier;

  async function issueToken(userId: string, purpose: AuthTokenPurpose, ttlMs: number): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await store.saveAuthToken({ tokenHash: sha256(token), userId, purpose, expiresAt: new Date(now().getTime() + ttlMs) });
    return token;
  }

  /** Counts one request against the key; false when the key is over its limit. */
  async function take(l: Limiter, key: string): Promise<boolean> {
    if (!(await l.allow(key))) return false;
    await l.fail(key);
    return true;
  }

  async function startSession(userId: string, workspaceId: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
    await store.saveSession({ tokenHash: sha256(token), userId, workspaceId, expiresAt });
    return { token, expiresAt };
  }

  return {
    /** `limitKey` (the client IP) caps how many accounts one client can create; leave it out only in tests and scripts. */
    async signUp(email: string, password: string, limitKey?: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const e = email.trim();
      if (!EMAIL_RE.test(e) || e.length > 254) return { ok: false, error: "invalid_email" };
      if (password.length < 10 || password.length > 200) return { ok: false, error: "weak_password" };
      if (limitKey !== undefined && !(await take(signupLimiter, `signup|${limitKey}`))) return { ok: false, error: "rate_limited" };
      const user = { id: randomUUID(), email: e, emailVerifiedAt: null, passwordHash: await hashPassword(password) };
      const created = await store.createUserWithWorkspace(user, { id: randomUUID(), name: `${e.split("@")[0]}'s workspace` });
      if (!created) return { ok: false, error: "email_taken" };
      const ws = await store.firstWorkspaceFor(user.id);
      const s = await startSession(user.id, ws!.id);
      return { ok: true, value: { user: { id: user.id, email: user.email, emailVerifiedAt: null }, ...s } };
    },

    /** `limitKey` should combine email and client IP so one attacker cannot lock out a victim from everywhere. */
    async signIn(email: string, password: string, limitKey: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const key = `${limitKey}|${email.trim().toLowerCase()}`;
      if (!(await limiter.allow(key))) return { ok: false, error: "rate_limited" };
      const u = await store.findUserByEmail(email.trim());
      // Verify against a dummy hash when the user is missing so timing does not reveal which emails exist.
      const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
      if (!u || !ok) { await limiter.fail(key); return { ok: false, error: "invalid_credentials" }; }
      await limiter.reset(key);
      const ws = await store.firstWorkspaceFor(u.id);
      if (!ws) return { ok: false, error: "invalid_credentials" };
      const s = await startSession(u.id, ws.id);
      return { ok: true, value: { user: { id: u.id, email: u.email, emailVerifiedAt: u.emailVerifiedAt }, ...s } };
    },

    /**
     * Emails a reset link when the address has an account. Answers the same way whether or not it does,
     * so the form cannot be used to find out who has an account. Run it after the response is sent
     * (Next.js `after`) so response timing does not reveal it either.
     */
    async requestPasswordReset(email: string, limitKey: string): Promise<Result<void>> {
      const e = email.trim().toLowerCase();
      if (!EMAIL_RE.test(e)) return { ok: false, error: "invalid_email" };
      if (!(await take(requestLimiter, `reset|${e}`))) return { ok: false, error: "rate_limited" };
      if (!(await take(limiter, `reset-ip|${limitKey}`))) return { ok: false, error: "rate_limited" };
      const u = await store.findUserByEmail(e);
      if (!u) return { ok: true, value: undefined };
      if (!notifier) return { ok: false, error: "email_unavailable" };
      const token = await issueToken(u.id, "password_reset", PASSWORD_RESET_TTL_MS);
      try {
        await notifier.passwordReset({ id: u.id, email: u.email, emailVerifiedAt: u.emailVerifiedAt }, token);
      } catch {
        return { ok: false, error: "email_unavailable" };
      }
      return { ok: true, value: undefined };
    },

    /**
     * Sets a new password from a reset link, signs out every session (a reset often follows a compromise),
     * voids the user's other reset links, and starts a fresh session. Opening the link also proves the
     * address, so it counts as verified. A weak password leaves the link usable.
     */
    async resetPassword(token: string, newPassword: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      if (newPassword.length < 10 || newPassword.length > 200) return { ok: false, error: "weak_password" };
      const hit = await store.consumeAuthToken(sha256(token), "password_reset", now());
      if (!hit) return { ok: false, error: "invalid_token" };
      await store.setPasswordAndRevokeSessions(hit.userId, await hashPassword(newPassword));
      await store.deleteAuthTokens(hit.userId, "password_reset");
      await store.markEmailVerified(hit.userId, now());
      const [user, ws] = await Promise.all([store.findUserById(hit.userId), store.firstWorkspaceFor(hit.userId)]);
      if (!user || !ws) return { ok: false, error: "invalid_token" };
      const s = await startSession(user.id, ws.id);
      return { ok: true, value: { user, ...s } };
    },

    /** Emails a verification link. Call after sign-up and from the "resend" button. */
    async sendEmailVerification(userId: string): Promise<Result<void>> {
      const user = await store.findUserById(userId);
      if (!user) return { ok: false, error: "invalid_credentials" };
      if (user.emailVerifiedAt) return { ok: false, error: "already_verified" };
      if (!notifier) return { ok: false, error: "email_unavailable" };
      if (!(await take(requestLimiter, `verify|${userId}`))) return { ok: false, error: "rate_limited" };
      const token = await issueToken(userId, "email_verification", EMAIL_VERIFICATION_TTL_MS);
      try {
        await notifier.emailVerification(user, token);
      } catch {
        return { ok: false, error: "email_unavailable" };
      }
      return { ok: true, value: undefined };
    },

    /** Marks the address verified. Older verification links stop working once one is used. */
    async verifyEmail(token: string): Promise<Result<void>> {
      const hit = await store.consumeAuthToken(sha256(token), "email_verification", now());
      if (!hit) return { ok: false, error: "invalid_token" };
      await store.markEmailVerified(hit.userId, now());
      await store.deleteAuthTokens(hit.userId, "email_verification");
      return { ok: true, value: undefined };
    },

    async signOut(token: string): Promise<void> {
      await store.deleteSession(sha256(token));
    },

    /** Resolves a cookie token to the user and workspace, or null if missing, unknown or expired. */
    async resolveSession(token: string | undefined | null): Promise<{ user: User; workspace: Workspace } | null> {
      if (!token) return null;
      const rec = await store.findSession(sha256(token));
      if (!rec) return null;
      if (rec.expiresAt.getTime() <= now().getTime()) { await store.deleteSession(rec.tokenHash); return null; }
      const [user, workspace] = await Promise.all([store.findUserById(rec.userId), store.findWorkspace(rec.workspaceId, rec.userId)]);
      return user && workspace ? { user, workspace } : null;
    },
  };
}

// Valid scrypt hash of a random string, used only to equalize timing for unknown emails.
const DUMMY_HASH = "scrypt:16384:8:1:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
