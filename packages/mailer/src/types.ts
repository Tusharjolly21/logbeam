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
