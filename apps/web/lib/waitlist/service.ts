import { hashLeaveToken, isLeaveToken, newLeaveToken, normalizeEmail, sourcePath } from "./core";
import type { JoinResult, WaitlistLimiter, WaitlistStore } from "./types";

export interface WaitlistServiceDeps {
  store: WaitlistStore;
  /** Attempts per IP. Every attempt counts, so a script cannot fill the list from one address. */
  limiter: WaitlistLimiter;
  now?: () => Date;
  newToken?: () => string;
}

export interface WaitlistService {
  join(input: { email: unknown; source: unknown; ip: string }): Promise<JoinResult>;
  /** Removes the address behind a leave link. False when the link is unknown or already used. */
  leave(token: unknown): Promise<boolean>;
  count(): Promise<number>;
}

export function createWaitlistService({ store, limiter, now = () => new Date(), newToken = newLeaveToken }: WaitlistServiceDeps): WaitlistService {
  return {
    async join({ email: rawEmail, source, ip }) {
      const echo = typeof rawEmail === "string" ? rawEmail.trim().slice(0, 320) : "";
      if (!(await limiter.allow(ip))) return { ok: false, error: "rate_limited", email: echo };
      await limiter.fail(ip);
      const email = normalizeEmail(rawEmail);
      if (!email) return { ok: false, error: "invalid_email", email: echo };
      const leaveToken = newToken();
      const added = await store.add({ email, source: sourcePath(source), leaveTokenHash: hashLeaveToken(leaveToken), createdAt: now() });
      // The same answer whether or not the address was already there; only a new entry gets the email.
      return { ok: true, email, welcome: added ? { leaveToken } : null };
    },
    async leave(token) {
      if (!isLeaveToken(token)) return false;
      return store.removeByLeaveToken(hashLeaveToken(token));
    },
    count: () => store.count(),
  };
}

const MESSAGES: Record<"invalid_email" | "rate_limited", string> = {
  invalid_email: "Enter a valid email address.",
  rate_limited: "Too many tries from this network. Try again in an hour.",
};

export function joinErrorMessage(error: keyof typeof MESSAGES): string {
  return MESSAGES[error];
}
