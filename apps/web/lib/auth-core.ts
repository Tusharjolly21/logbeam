import { createAuthService, createMemoryStore, createPostgresStore, type AuthError, type AuthStore } from "@logbeam/auth";
import { poolFor } from "./db";

export const SESSION_COOKIE = "lb_session";

type Env = Record<string, string | undefined>;

export type AuthService = ReturnType<typeof createAuthService>;

/**
 * Postgres when DATABASE_URL is set (apply db/postgres/001_auth.sql first). In demo mode without a
 * database, an in-memory store is used: accounts last until the server restarts.
 */
export function createAuthFromEnv(env: Env = process.env): { service: AuthService; store: AuthStore; persistent: boolean } {
  if (env.DATABASE_URL) {
    const store = createPostgresStore(poolFor(env.DATABASE_URL));
    return { service: createAuthService({ store }), store, persistent: true };
  }
  if (env.LOGBEAM_DEMO_DATA === "1") {
    const store = createMemoryStore();
    return { service: createAuthService({ store }), store, persistent: false };
  }
  throw new Error("No account database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for a throwaway in-memory store)");
}

/** Sign-up is closed unless LOGBEAM_ALLOW_SIGNUP=1, so a deployed instance is not open to strangers by accident. */
export function signupEnabled(env: Env = process.env): boolean {
  return env.LOGBEAM_ALLOW_SIGNUP === "1";
}

const MESSAGES: Record<AuthError, string> = {
  invalid_email: "Enter a valid email address.",
  weak_password: "Use a password of at least 10 characters.",
  email_taken: "An account with this email already exists. Log in instead.",
  invalid_credentials: "Wrong email or password.",
  rate_limited: "Too many attempts. Try again in 15 minutes.",
};

export function authErrorMessage(error: AuthError): string {
  return MESSAGES[error];
}

/** First address in x-forwarded-for / cf-connecting-ip, used only as a rate-limit key. */
export function clientIp(h: { get(name: string): string | null }): string {
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}
