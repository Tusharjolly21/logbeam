import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "./password";
import type { AuthNotifier, AuthStore, AuthTokenPurpose, User, Workspace } from "./types";

/** Name of the workspace someone gets at sign-up: "ada's workspace". */
export const personalWorkspaceName = (email: string) => `${email.trim().split("@")[0]}'s workspace`;

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_NAME_LENGTH = 80;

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
  | "email_unavailable"
  | "invalid_name"
  /** The account owns a workspace that has other members: transfer it first. */
  | "owns_shared_workspace";
export type Result<T> = { ok: true; value: T } | { ok: false; error: AuthError };

/**
 * Counts attempts per key in a sliding window. The in-memory one below suits one long-lived server;
 * where requests are spread over many short-lived processes (Cloudflare Workers), use a shared one
 * such as createPostgresLimiter, or each process would get its own allowance.
 */
export interface Limiter {
  /**
   * Counts one attempt for the key and returns true, or returns false (counting nothing) when the key
   * is already at its limit. Atomic: of simultaneous calls only as many as the limit allows get true.
   * Use it before a password check, then reset() on success, so parallel guesses can't race the count.
   */
  take(key: string): boolean | Promise<boolean>;
  /** Returns true when this key is under its limit, without counting. */
  allow(key: string): boolean | Promise<boolean>;
  fail(key: string): void | Promise<void>;
  reset(key: string): void | Promise<void>;
}

/** In-memory failed-attempt limiter: 5 failures per key per 15 minutes, per process. */
export function createLimiter(now: () => number = Date.now, max = 5, windowMs = 15 * 60 * 1000): Limiter {
  const fails = new Map<string, number[]>();
  const recent = (k: string) => (fails.get(k) ?? []).filter((t) => now() - t < windowMs);
  return {
    take(k) {
      const r = recent(k);
      if (r.length >= max) return false;
      fails.set(k, [...r, now()]);
      return true;
    },
    allow: (k) => recent(k).length < max,
    fail(k) { fails.set(k, [...recent(k), now()]); },
    reset(k) { fails.delete(k); },
  };
}

export interface AuthOptions {
  store: AuthStore;
  now?: () => Date;
  /** Password attempts per client and address (sign-in), and per user (change password, delete account). Default 5 per 15 minutes. */
  limiter?: Limiter;
  /**
   * Sign-in attempts per account, whatever the client: caps guessing from many addresses at once.
   * Higher than `limiter` so the owner is rarely locked out by someone else. Default 30 per hour.
   */
  accountLimiter?: Limiter;
  /** Emails a user can trigger (reset, verification): every request counts. Default 3 per address per hour. */
  requestLimiter?: Limiter;
  /** New accounts per client (the `limitKey` given to signUp): every attempt counts. Default 5 per hour. */
  signupLimiter?: Limiter;
  /** Sends reset and verification emails. Without it those flows answer email_unavailable. */
  notifier?: AuthNotifier;
}

/**
 * One spelling of an address for attempt counting. Postgres matches addresses with lower(), which maps
 * "İ" to "i", while JavaScript's toLowerCase gives "i" plus a combining dot: without folding, each
 * "i" could be typed two ways for a fresh allowance on the same account. Accents and compatibility
 * forms fold away (NFKD, marks dropped), then case.
 */
export function limitAddress(email: string): string {
  return email.trim().normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function createAuthService(opts: AuthOptions) {
  const { store } = opts;
  const now = opts.now ?? (() => new Date());
  const limiter = opts.limiter ?? createLimiter();
  const accountLimiter = opts.accountLimiter ?? createLimiter(() => now().getTime(), 30, 60 * 60 * 1000);
  const requestLimiter = opts.requestLimiter ?? createLimiter(() => now().getTime(), 3, 60 * 60 * 1000);
  const signupLimiter = opts.signupLimiter ?? createLimiter(() => now().getTime(), 5, 60 * 60 * 1000);
  const notifier = opts.notifier;

  async function issueToken(userId: string, purpose: AuthTokenPurpose, ttlMs: number): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await store.saveAuthToken({ tokenHash: sha256(token), userId, purpose, expiresAt: new Date(now().getTime() + ttlMs) });
    return token;
  }

  async function startSession(userId: string, workspaceId: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
    await store.saveSession({ tokenHash: sha256(token), userId, workspaceId, expiresAt });
    return { token, expiresAt };
  }

  /**
   * The user's first workspace. Someone who left or was removed from every workspace they were in
   * gets a new one of their own, so they can still sign in and start over.
   */
  async function workspaceOrNew(u: User): Promise<Workspace> {
    const ws = await store.firstWorkspaceFor(u.id);
    if (ws) return ws;
    await store.createWorkspaceFor(u.id, { id: randomUUID(), name: personalWorkspaceName(u.email) });
    return (await store.firstWorkspaceFor(u.id))!;
  }

  return {
    /** `limitKey` (the client IP) caps how many accounts one client can create; leave it out only in tests and scripts. */
    async signUp(email: string, password: string, limitKey?: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const e = email.trim();
      if (!EMAIL_RE.test(e) || e.length > 254) return { ok: false, error: "invalid_email" };
      if (password.length < 10 || password.length > 200) return { ok: false, error: "weak_password" };
      if (limitKey !== undefined && !(await signupLimiter.take(`signup|${limitKey}`))) return { ok: false, error: "rate_limited" };
      const user = { id: randomUUID(), email: e, emailVerifiedAt: null, passwordHash: await hashPassword(password) };
      const created = await store.createUserWithWorkspace(user, { id: randomUUID(), name: personalWorkspaceName(e) });
      if (!created) return { ok: false, error: "email_taken" };
      const ws = await store.firstWorkspaceFor(user.id);
      const s = await startSession(user.id, ws!.id);
      return { ok: true, value: { user: { id: user.id, email: user.email, emailVerifiedAt: null }, ...s } };
    },

    /**
     * Creates an account that belongs to no workspace yet, for someone joining through an
     * invitation: the caller adds the membership, then starts a session with startSession.
     * `verified` marks the address as proven (the invitation link was opened from that inbox).
     */
    async createAccount(email: string, password: string, opts: { verified: boolean; limitKey?: string }): Promise<Result<User>> {
      const e = email.trim();
      if (!EMAIL_RE.test(e) || e.length > 254) return { ok: false, error: "invalid_email" };
      if (password.length < 10 || password.length > 200) return { ok: false, error: "weak_password" };
      if (opts.limitKey !== undefined && !(await signupLimiter.take(`signup|${opts.limitKey}`))) return { ok: false, error: "rate_limited" };
      const user = { id: randomUUID(), email: e, emailVerifiedAt: opts.verified ? now() : null, passwordHash: await hashPassword(password) };
      if (!(await store.createUser(user))) return { ok: false, error: "email_taken" };
      return { ok: true, value: { id: user.id, email: user.email, emailVerifiedAt: user.emailVerifiedAt } };
    },

    /** Starts a session in a workspace the user belongs to (after joining one). */
    async startSession(userId: string, workspaceId: string): Promise<Result<{ token: string; expiresAt: Date }>> {
      if (!(await store.findWorkspace(workspaceId, userId))) return { ok: false, error: "invalid_credentials" };
      return { ok: true, value: await startSession(userId, workspaceId) };
    },

    /** Every workspace the user belongs to, oldest first, for the workspace switcher. */
    workspacesFor(userId: string): Promise<Workspace[]> {
      return store.listWorkspacesFor(userId);
    },

    /** Moves the session to another workspace of the same user. False if they are not a member of it. */
    async switchWorkspace(token: string, workspaceId: string): Promise<boolean> {
      const rec = token ? await store.findSession(sha256(token)) : null;
      if (!rec || rec.expiresAt.getTime() <= now().getTime()) return false;
      if (!(await store.findWorkspace(workspaceId, rec.userId))) return false;
      await store.moveSession(rec.tokenHash, workspaceId);
      return true;
    },

    /**
     * `limitKey` is the client (IP, or its /64 for IPv6), or null when the client is not known. Every
     * attempt is counted before the password check, so simultaneous guesses can't race the count:
     * 5 per 15 minutes per client and address, and 30 per hour per address from anywhere. A success
     * clears both, so the owner is not held back by their own typos.
     */
    async signIn(email: string, password: string, limitKey: string | null): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const address = limitAddress(email);
      const clientKey = limitKey === null ? null : `${limitKey}|${address}`;
      if (clientKey !== null && !(await limiter.take(clientKey))) return { ok: false, error: "rate_limited" };
      if (!(await accountLimiter.take(`account|${address}`))) return { ok: false, error: "rate_limited" };
      const u = await store.findUserByEmail(email.trim());
      // Verify against a dummy hash when the user is missing so timing does not reveal which emails exist.
      const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
      if (!u || !ok) return { ok: false, error: "invalid_credentials" };
      if (clientKey !== null) await limiter.reset(clientKey);
      await accountLimiter.reset(`account|${address}`);
      const ws = await workspaceOrNew(u);
      const s = await startSession(u.id, ws.id);
      return { ok: true, value: { user: { id: u.id, email: u.email, emailVerifiedAt: u.emailVerifiedAt }, ...s } };
    },

    /**
     * Emails a reset link when the address has an account. Answers the same way whether or not it does,
     * so the form cannot be used to find out who has an account. Run it after the response is sent
     * (Next.js `after`) so response timing does not reveal it either.
     */
    async requestPasswordReset(email: string, limitKey: string | null): Promise<Result<void>> {
      const e = email.trim().toLowerCase();
      if (!EMAIL_RE.test(e)) return { ok: false, error: "invalid_email" };
      // The client's limit comes first, and the address's 3 per hour is only spent on an email that
      // really goes out: a refused request must not use up the owner's own resets.
      if (limitKey !== null && !(await limiter.take(`reset-ip|${limitKey}`))) return { ok: false, error: "rate_limited" };
      const u = await store.findUserByEmail(e);
      if (!u) return { ok: true, value: undefined };
      if (!notifier) return { ok: false, error: "email_unavailable" };
      if (!(await requestLimiter.take(`reset|${limitAddress(e)}`))) return { ok: false, error: "rate_limited" };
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
      const user = await store.findUserById(hit.userId);
      if (!user) return { ok: false, error: "invalid_token" };
      const ws = await workspaceOrNew(user);
      const s = await startSession(user.id, ws.id);
      return { ok: true, value: { user, ...s } };
    },

    /** Emails a verification link. Call after sign-up and from the "resend" button. */
    async sendEmailVerification(userId: string): Promise<Result<void>> {
      const user = await store.findUserById(userId);
      if (!user) return { ok: false, error: "invalid_credentials" };
      if (user.emailVerifiedAt) return { ok: false, error: "already_verified" };
      if (!notifier) return { ok: false, error: "email_unavailable" };
      if (!(await requestLimiter.take(`verify|${userId}`))) return { ok: false, error: "rate_limited" };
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

    /** Sets the display name shown to teammates. Blank clears it. */
    async updateProfile(userId: string, name: string): Promise<Result<User>> {
      const n = name.trim().replace(/\s+/g, " ");
      if (n.length > MAX_NAME_LENGTH || /[\u0000-\u001f<>]/.test(n)) return { ok: false, error: "invalid_name" };
      await store.setName(userId, n || null);
      const user = await store.findUserById(userId);
      return user ? { ok: true, value: user } : { ok: false, error: "invalid_credentials" };
    },

    /**
     * Changes the password after checking the current one. Every session ends (a change often
     * follows a worry about who else is signed in) and a new one starts in `workspaceId`, so the
     * person making the change stays signed in here.
     */
    async changePassword(userId: string, workspaceId: string, current: string, next: string): Promise<Result<{ token: string; expiresAt: Date }>> {
      const key = `change|${userId}`;
      if (!(await limiter.take(key))) return { ok: false, error: "rate_limited" };
      const user = await store.findUserById(userId);
      const stored = user ? await store.findUserByEmail(user.email) : null;
      if (!stored || !(await verifyPassword(current, stored.passwordHash))) return { ok: false, error: "invalid_credentials" };
      await limiter.reset(key);
      if (next.length < 10 || next.length > 200) return { ok: false, error: "weak_password" };
      await store.setPasswordAndRevokeSessions(userId, await hashPassword(next));
      const ws = (await store.findWorkspace(workspaceId, userId)) ?? (await workspaceOrNew(stored));
      return { ok: true, value: await startSession(userId, ws.id) };
    },

    /**
     * What deleting the account would do: workspaces deleted with it (they have no one else),
     * workspaces it would just leave, and owned workspaces with other members, which block it.
     */
    async deletionPlan(userId: string): Promise<{ deletes: Workspace[]; leaves: Workspace[]; blocking: Workspace[] }> {
      const all = await store.listWorkspacesFor(userId);
      const plan = { deletes: [] as Workspace[], leaves: [] as Workspace[], blocking: [] as Workspace[] };
      for (const w of all) {
        if (w.role !== "owner") plan.leaves.push(w);
        else if ((await store.memberCount(w.id)) > 1) plan.blocking.push(w);
        else plan.deletes.push(w);
      }
      return plan;
    },

    /**
     * Deletes the account after checking the password, with every workspace only this account
     * belongs to (and their sites). Refused while it owns a workspace that has other members.
     */
    async deleteAccount(userId: string, password: string): Promise<Result<{ deletedWorkspaceIds: string[] }>> {
      const key = `delete|${userId}`;
      if (!(await limiter.take(key))) return { ok: false, error: "rate_limited" };
      const user = await store.findUserById(userId);
      const stored = user ? await store.findUserByEmail(user.email) : null;
      if (!stored || !(await verifyPassword(password, stored.passwordHash))) return { ok: false, error: "invalid_credentials" };
      await limiter.reset(key);
      const done = await store.deleteUser(userId);
      return done ? { ok: true, value: done } : { ok: false, error: "owns_shared_workspace" };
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
      if (!user) return null;
      if (workspace) return { user, workspace };
      // Removed from (or left) the session's workspace: carry on in another one, if they have one.
      const other = await store.firstWorkspaceFor(user.id);
      if (!other) return null;
      await store.moveSession(rec.tokenHash, other.id);
      return { user, workspace: other };
    },
  };
}

// Valid scrypt hash of a random string, used only to equalize timing for unknown emails.
const DUMMY_HASH = "scrypt:16384:8:1:00000000000000000000000000000000:0000000000000000000000000000000000000000000000000000000000000000";
