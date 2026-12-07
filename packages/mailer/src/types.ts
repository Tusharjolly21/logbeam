/** One transactional email to one recipient. The sender is fixed per mailer (MAIL_FROM), not per message. */
export interface EmailMessage {
  to: string;
  subject: string;
  /** Plain-text body. Always required: some clients show only this, and it is what the console mailer prints. */
  text: string;
  html: string;
  replyTo?: string;
  /**
   * Providers that support it send a message at most once per key (Resend keeps keys for 24 hours).
   * Use a stable key per logical email, e.g. `usage-warning/<workspace>/<month>/80`.
   */
  idempotencyKey?: string;
  /** Short machine name for logs and provider analytics, e.g. `password_reset`. Letters, digits, `_` and `-`. */
  category?: string;
  /**
   * For recurring emails (reports): an https link that stops them in one click. Sent as the
   * List-Unsubscribe and List-Unsubscribe-Post headers (RFC 8058), which Gmail and Yahoo ask of
   * senders of regular mail, so the inbox shows its own Unsubscribe button. The link must accept
   * a POST with the body `List-Unsubscribe=One-Click`.
   */
  unsubscribeUrl?: string;
}

/** The List-Unsubscribe headers for a message, or none. Shared by the providers that take raw headers. */
export function unsubscribeHeaders(m: Pick<EmailMessage, "unsubscribeUrl">): Record<string, string> {
  return m.unsubscribeUrl ? { "List-Unsubscribe": `<${m.unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : {};
}

/**
 * - invalid_message: the message itself is malformed; never retry.
 * - rejected: the provider refused it (bad key, unverified domain, bounced address); retrying will not help.
 * - rate_limited / unavailable: transient; a later retry may succeed.
 */
export type SendError = "invalid_message" | "rejected" | "rate_limited" | "unavailable";

export type SendResult = { ok: true; id: string } | { ok: false; error: SendError; message: string };

export type MailerKind = "resend" | "smtp" | "console" | "memory";

/** Delivery port. Implementations never throw: every failure comes back as a SendResult. */
export interface Mailer {
  readonly kind: MailerKind;
  send(message: EmailMessage): Promise<SendResult>;
}
