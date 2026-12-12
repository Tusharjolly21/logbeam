import { normalizeEmail } from "../waitlist/core";
import { hashConfirmToken, isRecipientToken, newRecipientToken } from "./tokens";
import {
  CONFIRM_TTL_MS,
  MAX_EXTRA_RECIPIENTS,
  RESEND_COOLDOWN_MS,
  recipientState,
  type AlertRecipient,
  type AlertRecipientStore,
  type SendLimiter,
} from "./types";

export interface AlertRecipientServiceDeps {
  store: AlertRecipientStore;
  /** Confirmation emails per site (key: site id). */
  siteLimiter: SendLimiter;
  /** Confirmation emails per address, across sites (key: the address). */
  addressLimiter: SendLimiter;
  now?: () => Date;
  newToken?: () => string;
  newId?: () => string;
  max?: number;
}

export type AddError = "invalid_email" | "already_admin" | "exists" | "limit" | "rate_limited";
export type ResendError = "not_found" | "not_waiting" | "too_soon" | "rate_limited";

/** A confirmation email to send: the token goes only into the email, never back to the screen. */
export interface ConfirmationToSend {
  recipient: AlertRecipient;
  token: string;
}

export type AddResult = { ok: true; send: ConfirmationToSend } | { ok: false; error: AddError };
export type ResendResult = { ok: true; send: ConfirmationToSend } | { ok: false; error: ResendError };

/** What a confirmation link opens to. */
export type ConfirmLookup =
  | { state: "invalid" }
  | { state: "expired" | "waiting" | "active" | "stopped"; recipient: AlertRecipient };

/** Who gets an alert email outside the owners and admins: the address and its stop token. */
export interface ExtraRecipient {
  email: string;
  stopToken: string;
}

export interface AlertRecipientService {
  list(siteId: string): Promise<AlertRecipient[]>;
  /** Adds an address and returns the confirmation email to send. `adminEmails` already get every alert. */
  add(input: { siteId: string; email: unknown; addedBy: string | null; adminEmails: readonly string[] }): Promise<AddResult>;
  /** A fresh link for an address still waiting (or whose link expired). */
  resend(siteId: string, id: string): Promise<ResendResult>;
  remove(siteId: string, id: string): Promise<boolean>;
  /** Reads a confirmation link without changing anything: mail scanners open every link. */
  lookupConfirm(token: unknown): Promise<ConfirmLookup>;
  /** The Confirm button. */
  confirm(token: unknown): Promise<ConfirmLookup>;
  /** The "No, don't send me these" button: turns the address off so the link cannot be sent again. */
  decline(token: unknown): Promise<ConfirmLookup>;
  lookupStop(token: unknown): Promise<AlertRecipient | null>;
  /** The stop link (page button or the inbox's one-click unsubscribe). Returns the address, already off or not. */
  stop(token: unknown): Promise<AlertRecipient | null>;
  /** Confirmed addresses that still want this site's alerts. */
  active(siteId: string): Promise<ExtraRecipient[]>;
}

export function createAlertRecipientService(deps: AlertRecipientServiceDeps): AlertRecipientService {
  const { store, siteLimiter, addressLimiter } = deps;
  const now = deps.now ?? (() => new Date());
  const newToken = deps.newToken ?? newRecipientToken;
  const newId = deps.newId ?? (() => crypto.randomUUID());
  const max = deps.max ?? MAX_EXTRA_RECIPIENTS;

  /** Both budgets must have room; both are spent together, only when an email will go out. */
  async function spend(siteId: string, email: string): Promise<boolean> {
    if (!(await siteLimiter.allow(siteId)) || !(await addressLimiter.allow(email))) return false;
    await Promise.all([siteLimiter.fail(siteId), addressLimiter.fail(email)]);
    return true;
  }

  async function lookup(token: unknown): Promise<ConfirmLookup> {
    if (!isRecipientToken(token)) return { state: "invalid" };
    const recipient = await store.findByConfirmHash(hashConfirmToken(token));
    if (!recipient) return { state: "invalid" };
    return { state: recipientState(recipient, now()), recipient };
  }

  return {
    list: (siteId) => store.list(siteId),

    async add({ siteId, email: raw, addedBy, adminEmails }) {
      const email = normalizeEmail(raw);
      if (!email) return { ok: false, error: "invalid_email" };
      if (adminEmails.some((a) => a.toLowerCase() === email)) return { ok: false, error: "already_admin" };
      const current = await store.list(siteId);
      if (current.some((r) => r.email === email)) return { ok: false, error: "exists" };
      if (current.length >= max) return { ok: false, error: "limit" };
      if (!(await spend(siteId, email))) return { ok: false, error: "rate_limited" };
      const token = newToken();
      const at = now();
      const recipient: AlertRecipient = {
        id: newId(),
        siteId,
        email,
        addedBy,
        confirmTokenHash: hashConfirmToken(token),
        confirmSentAt: at,
        confirmedAt: null,
        stoppedAt: null,
        stopToken: newToken(),
        createdAt: at,
      };
      const outcome = await store.add(recipient, max);
      if (outcome !== "added") return { ok: false, error: outcome };
      return { ok: true, send: { recipient, token } };
    },

    async resend(siteId, id) {
      const r = (await store.list(siteId)).find((x) => x.id === id);
      if (!r) return { ok: false, error: "not_found" };
      const at = now();
      const state = recipientState(r, at);
      if (state !== "waiting" && state !== "expired") return { ok: false, error: "not_waiting" };
      if (at.getTime() - r.confirmSentAt.getTime() < RESEND_COOLDOWN_MS) return { ok: false, error: "too_soon" };
      if (!(await spend(siteId, r.email))) return { ok: false, error: "rate_limited" };
      const token = newToken();
      const renewed = await store.renewConfirm(siteId, id, hashConfirmToken(token), at);
      return renewed ? { ok: true, send: { recipient: renewed, token } } : { ok: false, error: "not_waiting" };
    },

    remove: (siteId, id) => store.remove(siteId, id),

    lookupConfirm: lookup,

    async confirm(token) {
      const found = await lookup(token);
      if (found.state !== "waiting") return found;
      const confirmed = await store.confirm(found.recipient.id, now());
      // A second press, or one racing it, finds it already on.
      return confirmed ? { state: "active", recipient: confirmed } : lookup(token);
    },

    async decline(token) {
      const found = await lookup(token);
      if (found.state === "invalid" || found.state === "stopped") return found;
      const stopped = await store.stop(found.recipient.id, now());
      return { state: "stopped", recipient: stopped ?? found.recipient };
    },

    async lookupStop(token) {
      return isRecipientToken(token) ? store.findByStopToken(token) : null;
    },

    async stop(token) {
      if (!isRecipientToken(token)) return null;
      const r = await store.findByStopToken(token);
      if (!r) return null;
      return (await store.stop(r.id, now())) ?? r;
    },

    async active(siteId) {
      const at = now();
      return (await store.list(siteId)).filter((r) => recipientState(r, at) === "active").map((r) => ({ email: r.email, stopToken: r.stopToken }));
    },
  };
}

const ADD_MESSAGES: Record<AddError, string> = {
  invalid_email: "Enter a valid email address.",
  already_admin: "That person is an owner or admin here, so they already get these alerts.",
  exists: "That address is already on the list.",
  limit: `A site can have up to ${MAX_EXTRA_RECIPIENTS} extra addresses. Remove one to add another.`,
  rate_limited: "Too many confirmation emails today. Try again tomorrow.",
};

const RESEND_MESSAGES: Record<ResendError, string> = {
  not_found: "That address is already gone.",
  not_waiting: "That address does not need a new link.",
  too_soon: "A link went out a few minutes ago. Give it a moment to arrive, and check spam.",
  rate_limited: "Too many confirmation emails today. Try again tomorrow.",
};

export const addErrorMessage = (e: AddError) => ADD_MESSAGES[e];
export const resendErrorMessage = (e: ResendError) => RESEND_MESSAGES[e];

/** Owners and admins first, then extra addresses nobody else already covers (an extra who became an admin gets one email). */
export function alertAudience(admins: readonly string[], extras: readonly ExtraRecipient[]): { email: string; stopToken: string | null }[] {
  const seen = new Set<string>();
  const out: { email: string; stopToken: string | null }[] = [];
  for (const email of admins) {
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ email, stopToken: null });
  }
  for (const x of extras) {
    if (seen.has(x.email)) continue;
    seen.add(x.email);
    out.push({ email: x.email, stopToken: x.stopToken });
  }
  return out;
}
