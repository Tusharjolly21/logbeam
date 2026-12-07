import { createConsoleMailer } from "./console";
import { createResendMailer } from "./resend";
import { createSmtpMailer } from "./smtp";
import type { Mailer } from "./types";

type Env = Record<string, string | undefined>;

export interface MailerRuntime {
  mailer: Mailer;
  /** False when emails are only printed to the server log (no provider configured). */
  delivers: boolean;
  /** Optional Reply-To for every message (MAIL_REPLY_TO). */
  replyTo?: string;
}

const DEFAULT_FROM = "LogBeam <no-reply@localhost>";
// "Name <a@b.c>" or a bare "a@b.c".
const FROM_RE = /^(?:[^<>\r\n]*<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/;

/**
 * Picks the delivery provider from env:
 * - RESEND_API_KEY: Resend (LogBeam Cloud).
 * - SMTP_URL: any SMTP server (self-hosted).
 * - neither: print emails to the server log, so development and mail-less self-hosts still show links.
 * Misconfiguration throws at boot rather than at the first password reset.
 */
export function mailerFromEnv(env: Env): MailerRuntime {
  const resendKey = env.RESEND_API_KEY?.trim();
  const smtpUrl = env.SMTP_URL?.trim();
  const replyTo = env.MAIL_REPLY_TO?.trim() || undefined;
  if (resendKey && smtpUrl) throw new Error("Set only one of RESEND_API_KEY and SMTP_URL");

  if (!resendKey && !smtpUrl) {
    return { mailer: createConsoleMailer({ from: env.MAIL_FROM?.trim() || DEFAULT_FROM }), delivers: false, replyTo };
  }

  const from = env.MAIL_FROM?.trim();
  if (!from || !FROM_RE.test(from)) throw new Error('Set MAIL_FROM to the sender address, e.g. "LogBeam <hello@logbeam.io>"');

  if (resendKey) return { mailer: createResendMailer({ apiKey: resendKey, from }), delivers: true, replyTo };

  if (!/^smtps?:\/\//i.test(smtpUrl!)) throw new Error("SMTP_URL must start with smtp:// or smtps://");
  return { mailer: createSmtpMailer({ url: smtpUrl!, from }), delivers: true, replyTo };
}
