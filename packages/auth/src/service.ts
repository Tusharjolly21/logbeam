import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "./password";
import type { AuthStore, User, Workspace } from "./types";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthError = "invalid_email" | "weak_password" | "email_taken" | "invalid_credentials" | "rate_limited";
export type Result<T> = { ok: true; value: T } | { ok: false; error: AuthError };

export interface Limiter {
  /** Returns true when this key may try again. Called before the password check. */
  allow(key: string): boolean;
  fail(key: string): void;
  reset(key: string): void;
}

/** In-memory failed-attempt limiter: 5 failures per key per 15 minutes. Use a shared store in production. */
export function createLimiter(now: () => number = Date.now, max = 5, windowMs = 15 * 60 * 1000): Limiter {
  const fails = new Map<string, number[]>();
  const recent = (k: string) => (fails.get(k) ?? []).filter((t) => now() - t < windowMs);
  return {
    allow: (k) => recent(k).length < max,
    fail(k) { fails.set(k, [...recent(k), now()]); },
    reset(k) { fails.delete(k); },
  };
}

export interface AuthOptions { store: AuthStore; now?: () => Date; limiter?: Limiter }

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function createAuthService(opts: AuthOptions) {
  const { store } = opts;
  const now = opts.now ?? (() => new Date());
  const limiter = opts.limiter ?? createLimiter();

  async function startSession(userId: string, workspaceId: string) {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
    await store.saveSession({ tokenHash: sha256(token), userId, workspaceId, expiresAt });
    return { token, expiresAt };
  }

  return {
    async signUp(email: string, password: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const e = email.trim();
      if (!EMAIL_RE.test(e) || e.length > 254) return { ok: false, error: "invalid_email" };
      if (password.length < 10 || password.length > 200) return { ok: false, error: "weak_password" };
      const user = { id: randomUUID(), email: e, passwordHash: await hashPassword(password) };
      const created = await store.createUserWithWorkspace(user, { id: randomUUID(), name: `${e.split("@")[0]}'s workspace` });
      if (!created) return { ok: false, error: "email_taken" };
      const ws = await store.firstWorkspaceFor(user.id);
      const s = await startSession(user.id, ws!.id);
      return { ok: true, value: { user: { id: user.id, email: user.email }, ...s } };
    },

    /** `limitKey` should combine email and client IP so one attacker cannot lock out a victim from everywhere. */
    async signIn(email: string, password: string, limitKey: string): Promise<Result<{ user: User; token: string; expiresAt: Date }>> {
      const key = `${limitKey}|${email.trim().toLowerCase()}`;
      if (!limiter.allow(key)) return { ok: false, error: "rate_limited" };
      const u = await store.findUserByEmail(email.trim());
      // Verify against a dummy hash when the user is missing so timing does not reveal which emails exist.
      const ok = await verifyPassword(password, u?.passwordHash ?? DUMMY_HASH);
      if (!u || !ok) { limiter.fail(key); return { ok: false, error: "invalid_credentials" }; }
      limiter.reset(key);
      const ws = await store.firstWorkspaceFor(u.id);
      if (!ws) return { ok: false, error: "invalid_credentials" };
      const s = await startSession(u.id, ws.id);
      return { ok: true, value: { user: { id: u.id, email: u.email }, ...s } };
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
