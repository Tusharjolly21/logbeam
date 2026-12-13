import {
  createPostgresLimiter,
  createTeamService,
  type InviteNotifier,
  type Queryable,
  type Role,
  type SeatPolicy,
  type TeamError,
  type TeamService,
  type TeamStore,
  type AuthStore,
} from "@logbeam/auth";

type Env = Record<string, string | undefined>;

export interface TeamDeps {
  store: TeamStore;
  accounts: Pick<AuthStore, "findUserById" | "findWorkspace">;
  seats: SeatPolicy;
  notifier?: InviteNotifier;
  /** With a database, invitation limits are kept there so they hold across server processes. */
  db?: Queryable;
}

export function createTeams({ store, accounts, seats, notifier, db }: TeamDeps): TeamService {
  return createTeamService({
    store,
    accounts,
    seats,
    notifier,
    limiter: db ? createPostgresLimiter(db, { name: "invite", max: 20, windowMs: 60 * 60_000 }) : undefined,
    recipientLimiter: db ? createPostgresLimiter(db, { name: "invite-recipient", max: 5, windowMs: 24 * 60 * 60_000 }) : undefined,
  });
}

/** Seats when self-hosted: LOGBEAM_MAX_SEATS, or no limit when unset. */
export function selfHostedSeatLimit(env: Env = process.env): number | null {
  if (env.LOGBEAM_MAX_SEATS === undefined || env.LOGBEAM_MAX_SEATS === "") return null;
  const n = Number(env.LOGBEAM_MAX_SEATS);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

const MESSAGES: Record<TeamError, string> = {
  forbidden: "Your role does not allow this.",
  invalid_email: "Enter a valid email address.",
  invalid_role: "Pick a role: admin or viewer.",
  already_member: "That person is already a member.",
  no_seats: "Every seat on your plan is taken. Upgrade for more seats, or remove someone first.",
  too_many_invites: "Too many open invitations. Withdraw some first.",
  rate_limited: "Too many invitations sent in the last hour. Try again later.",
  email_unavailable: "We could not send the invitation email. Try again in a few minutes.",
  invalid_invite: "This invitation has expired, was withdrawn or was already used. Ask for a new one.",
  wrong_account: "This invitation is for another email address.",
  not_found: "That member or invitation no longer exists.",
  owner_must_transfer: "The owner cannot leave. Make someone else the owner first.",
};

export function teamErrorMessage(error: TeamError): string {
  return MESSAGES[error];
}

export const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", viewer: "Viewer" };

export const ROLE_HELP: Record<Exclude<Role, "owner">, string> = {
  admin: "Can add sites, change settings and invite people.",
  viewer: "Can see every report, but cannot change anything.",
};

/** Any address on this site resolves against this origin; one that leaves it is someone else's. */
const SAME_SITE = "https://logbeam.invalid";

/**
 * Where to go after logging in. Only paths on this site, so a crafted link cannot send someone
 * elsewhere after they type their password. Browsers drop tabs and line breaks from addresses and
 * read a backslash as "/", so "/<tab>/evil.com" opens evil.com: the path is checked as the browser will read it,
 * and anything with control characters or backslashes is refused outright. Dot segments are folded
 * first, so "/.//evil.com" (which folds to "//evil.com") is refused too.
 */
export function safeNextPath(next: unknown, fallback = "/dashboard"): string {
  if (typeof next !== "string" || !next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  let url: URL;
  try {
    url = new URL(next, SAME_SITE);
  } catch {
    return fallback;
  }
  if (url.origin !== SAME_SITE) return fallback;
  const path = `${url.pathname}${url.search}${url.hash}`;
  // "/.//evil.com" normalises to "//evil.com", which a browser opens as another site.
  return path.startsWith("//") ? fallback : path;
}
