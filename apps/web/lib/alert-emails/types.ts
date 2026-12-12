/**
 * Extra addresses for a site's alert emails. Owners and admins of the workspace always get traffic alerts (email
 * channel) and site health emails; a site can add up to MAX_EXTRA_RECIPIENTS more, for people outside the workspace.
 * Each one gets a confirmation email first and receives nothing until its owner presses Confirm, so the feature cannot
 * be used to send mail to strangers. Every alert they get carries a link that stops them.
 */

/** Addresses per site, counting ones still waiting and ones that were turned off. */
export const MAX_EXTRA_RECIPIENTS = 10;
/** How long a confirmation link works. */
export const CONFIRM_TTL_MS = 7 * 24 * 3_600_000;
/** The least time between two confirmation emails to one address of one site. */
export const RESEND_COOLDOWN_MS = 10 * 60_000;
/** Confirmation emails one site may send in a day, whatever addresses they go to. */
export const SITE_SENDS_PER_DAY = 20;
/** Confirmation emails one address may get in a day, from every site together. */
export const ADDRESS_SENDS_PER_DAY = 3;

export type RecipientState = "waiting" | "expired" | "active" | "stopped";

export interface AlertRecipient {
  id: string;
  siteId: string;
  /** Lower-cased. */
  email: string;
  addedBy: string | null;
  confirmTokenHash: string;
  confirmSentAt: Date;
  confirmedAt: Date | null;
  stoppedAt: Date | null;
  /** In the "stop these alerts" link of every alert sent to this address. */
  stopToken: string;
  createdAt: Date;
}

export type NewRecipient = Pick<AlertRecipient, "id" | "siteId" | "email" | "addedBy" | "confirmTokenHash" | "confirmSentAt" | "stopToken">;

export type AddRecipientOutcome = "added" | "exists" | "limit";

/** Persistence port: Postgres in production (db/postgres/037_alert_recipients.sql), memory in tests and demo mode. */
export interface AlertRecipientStore {
  /** One site's addresses, oldest first. */
  list(siteId: string): Promise<AlertRecipient[]>;
  /** Adds one unless the site already has the address, or already has `max`. */
  add(r: NewRecipient, max: number): Promise<AddRecipientOutcome>;
  /** A new confirmation link for an address still waiting. Null when it is gone, confirmed or stopped. */
  renewConfirm(siteId: string, id: string, tokenHash: string, at: Date): Promise<AlertRecipient | null>;
  findByConfirmHash(tokenHash: string): Promise<AlertRecipient | null>;
  findByStopToken(token: string): Promise<AlertRecipient | null>;
  /** Marks a waiting address confirmed. Null when nothing changed (unknown, stopped or already confirmed). */
  confirm(id: string, at: Date): Promise<AlertRecipient | null>;
  /** Turns an address off. Null when it is unknown or already off. */
  stop(id: string, at: Date): Promise<AlertRecipient | null>;
  /** Only removes an address of this site. */
  remove(siteId: string, id: string): Promise<boolean>;
}

/** Counts attempts per key: the shape of @logbeam/auth's Limiter. */
export interface SendLimiter {
  allow(key: string): boolean | Promise<boolean>;
  fail(key: string): void | Promise<void>;
}

/** What a list row shows. */
export function recipientState(r: Pick<AlertRecipient, "confirmedAt" | "stoppedAt" | "confirmSentAt">, now: Date): RecipientState {
  if (r.stoppedAt) return "stopped";
  if (r.confirmedAt) return "active";
  return now.getTime() - r.confirmSentAt.getTime() > CONFIRM_TTL_MS ? "expired" : "waiting";
}
