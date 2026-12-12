import { MAX_EXTRA_RECIPIENTS, RESEND_COOLDOWN_MS, recipientState, type AlertRecipient, type RecipientState } from "./types";

/** What the settings screen shows of an extra address: never its tokens. */
export interface RecipientRow {
  id: string;
  email: string;
  state: RecipientState;
  /** The pill: "Waiting", "Link expired", "Getting alerts", "Turned off". */
  status: string;
  /** The line under the address. */
  detail: string;
  /** A new confirmation link can be sent now. */
  canResend: boolean;
}

const STATUS: Record<RecipientState, string> = { waiting: "Waiting", expired: "Link expired", active: "Getting alerts", stopped: "Turned off" };

/** `when` formats a time in the viewer's clock, e.g. "Dec 12, 10:04 AM". */
export function toRecipientRow(r: AlertRecipient, now: Date, when: (d: Date) => string): RecipientRow {
  const state = recipientState(r, now);
  const detail = {
    waiting: `Link sent ${when(r.confirmSentAt)}. Nothing goes out until they confirm.`,
    expired: `The link from ${when(r.confirmSentAt)} expired. Send a new one from the menu.`,
    active: `Confirmed ${when(r.confirmedAt ?? r.createdAt)}`,
    stopped: `They turned alerts off ${when(r.stoppedAt ?? r.createdAt)}`,
  }[state];
  const canResend = (state === "waiting" || state === "expired") && now.getTime() - r.confirmSentAt.getTime() >= RESEND_COOLDOWN_MS;
  return { id: r.id, email: r.email, state, status: STATUS[state], detail, canResend };
}

/** "3 of 10 used" style hint for the add row. */
export function slotsLeft(count: number, max = MAX_EXTRA_RECIPIENTS): string {
  const left = Math.max(0, max - count);
  return left === 0 ? `All ${max} places are used. Remove one to add another.` : `${left} of ${max} places left. They confirm by email before getting anything.`;
}
