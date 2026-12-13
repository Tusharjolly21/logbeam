import {
  createAuthService,
  createMemoryStores,
  createPostgresLimiter,
  createPostgresStore,
  createPostgresTeamStore,
  type AuthError,
  type AuthNotifier,
  type AuthStore,
  type TeamStore,
} from "@logbeam/auth";
import { ipv6Network } from "@logbeam/sites";
import { poolFor } from "./db";

export const SESSION_COOKIE = "lb_session";

type Env = Record<string, string | undefined>;

export type AuthService = ReturnType<typeof createAuthService>;

const MINUTE = 60_000;

export interface AuthRuntime {
  service: AuthService;
  store: AuthStore;
  /** Memberships and invitations, over the same tables (or the same in-memory data) as `store`. */
  teamStore: TeamStore;
  persistent: boolean;
}

/**
 * Postgres when DATABASE_URL is set (apply db/postgres/001_auth.sql first). Attempt limits are kept
 * there too (017_auth_rate_limits.sql), so they hold across every server process. In demo mode
 * without a database, an in-memory store is used: accounts last until the server restarts.
 */
export function createAuthFromEnv(
  env: Env = process.env,
  notifier?: AuthNotifier,
): AuthRuntime {
  if (env.DATABASE_URL) {
    const db = poolFor(env.DATABASE_URL);
    const store = createPostgresStore(db);
    const teamStore = createPostgresTeamStore(db);
    const service = createAuthService({
      store,
      notifier,
      limiter: createPostgresLimiter(db, { name: "signin", max: 5, windowMs: 15 * MINUTE }),
      accountLimiter: createPostgresLimiter(db, { name: "signin-account", max: 30, windowMs: 60 * MINUTE }),
      requestLimiter: createPostgresLimiter(db, { name: "email", max: 3, windowMs: 60 * MINUTE }),
      signupLimiter: createPostgresLimiter(db, { name: "signup", max: 5, windowMs: 60 * MINUTE }),
    });
    return { service, store, teamStore, persistent: true };
  }
  if (env.LOGBEAM_DEMO_DATA === "1") {
    const { auth: store, team: teamStore } = createMemoryStores();
    return { service: createAuthService({ store, notifier }), store, teamStore, persistent: false };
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
  rate_limited: "Too many attempts. Try again later.",
  invalid_token: "This link has expired or was already used. Ask for a new one.",
  already_verified: "Your email is already verified.",
  email_unavailable: "We could not send the email. Try again in a few minutes.",
  invalid_name: "Use a name of up to 80 characters.",
  owns_shared_workspace: "You own a workspace that has other members. Make someone else its owner first.",
};

export function authErrorMessage(error: AuthError): string {
  return MESSAGES[error];
}

type HeaderBag = { get(name: string): string | null };

/** On Cloudflare Workers (compatibility date 2022-03-21 or later) navigator.userAgent says so; on Node it is "Node.js/…". */
const onCloudflareWorkers = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";

/**
 * The visitor's address, from a source that can't be forged, or "unknown". Headers are only believed
 * when something trusted wrote them:
 * - on Cloudflare Workers (logbeam.io), cf-connecting-ip, which Cloudflare's edge always overwrites;
 * - LOGBEAM_TRUST_PROXY=cloudflare (a self-hosted server only reachable through Cloudflare): the same;
 * - LOGBEAM_TRUST_PROXY=1 (behind nginx, Caddy or a load balancer): the last x-forwarded-for entry,
 *   the one the proxy itself added (any earlier entry is whatever the client sent).
 * Anywhere else (plain `next start`, `next dev`) a client could send any address, so none is used.
 */
export function clientIp(h: HeaderBag, env: Env = process.env): string {
  const trust = env.LOGBEAM_TRUST_PROXY;
  if (onCloudflareWorkers() || trust === "cloudflare") return h.get("cf-connecting-ip")?.trim() || "unknown";
  if (trust === "1") return h.get("x-forwarded-for")?.split(",").at(-1)?.trim() || h.get("x-real-ip")?.trim() || "unknown";
  return "unknown";
}

/**
 * The client as a rate-limit key: the IPv4 address, or the /64 network of an IPv6 one (a single
 * device holds a whole /64, so per-address keys would hand it endless fresh allowances). Null when the
 * address is unknown: limits that could lock people out are then kept per account only, never on one
 * key shared by every visitor.
 */
export function rateLimitClient(h: HeaderBag, env: Env = process.env): string | null {
  const ip = clientIp(h, env);
  if (ip === "unknown") return null;
  return ipv6Network(ip) ?? ip;
}
