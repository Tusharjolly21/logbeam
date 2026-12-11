/** One address on the waitlist. */
export interface WaitlistEntry {
  /** Lower-cased. */
  email: string;
  /** The public page the visitor came from, such as /pricing, or "" when unknown. */
  source: string;
  createdAt: Date;
}

/** Where the waitlist is kept: Postgres in production (db/postgres/036_waitlist.sql), memory in demo mode. */
export interface WaitlistStore {
  /** Adds the address unless it is already there. True when it was new; an existing entry is left as it was. */
  add(entry: { email: string; source: string; leaveTokenHash: string; createdAt: Date }): Promise<boolean>;
  /** Removes the entry the leave link belongs to. True when there was one. */
  removeByLeaveToken(leaveTokenHash: string): Promise<boolean>;
  /** How many addresses are on the list. */
  count(): Promise<number>;
}

/** Counts attempts per key (the visitor's IP), the shape of @logbeam/auth's Limiter. */
export interface WaitlistLimiter {
  allow(key: string): boolean | Promise<boolean>;
  fail(key: string): void | Promise<void>;
}

export type JoinError = "invalid_email" | "rate_limited";

export type JoinResult =
  | { ok: true; email: string; /** Set only for a new entry: the welcome email goes out once, with this leave token. */ welcome: { leaveToken: string } | null }
  | { ok: false; error: JoinError; email: string };
