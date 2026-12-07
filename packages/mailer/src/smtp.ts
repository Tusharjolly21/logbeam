import { createTransport } from "nodemailer";
import { unsubscribeHeaders, type Mailer } from "./types";
import { invalid, validateMessage } from "./validate";

export interface SmtpConfig {
  /** `smtp://user:pass@host:587` (STARTTLS) or `smtps://user:pass@host:465`. Credentials URL-encoded. */
  url: string;
  from: string;
}

/** The one nodemailer call we use, so tests can stand in for a real SMTP server. */
export interface SmtpTransport {
  sendMail(message: Record<string, unknown>): Promise<{ messageId?: string }>;
}

const defaultTransport = (url: string): SmtpTransport => createTransport(url);

/** SMTP for self-hosted instances (any provider: Postmark, SES, Mailgun, a local relay). */
export function createSmtpMailer(cfg: SmtpConfig, transportFor: (url: string) => SmtpTransport = defaultTransport): Mailer {
  let transport: SmtpTransport | undefined;
  return {
    kind: "smtp",
    async send(m) {
      const problem = validateMessage(m);
      if (problem) return invalid(problem);
      transport ??= transportFor(cfg.url);
      try {
        const info = await transport.sendMail({
          from: cfg.from,
          to: m.to,
          subject: m.subject,
          text: m.text,
          html: m.html,
          ...(m.replyTo ? { replyTo: m.replyTo } : {}),
          headers: { ...(m.category ? { "X-LogBeam-Category": m.category } : {}), ...unsubscribeHeaders(m) },
        });
        return { ok: true, id: info.messageId ?? "" };
      } catch (e) {
        const code = (e as { responseCode?: unknown }).responseCode;
        const permanent = typeof code === "number" && code >= 500 && code < 600;
        return { ok: false, error: permanent ? "rejected" : "unavailable", message: `SMTP: ${e instanceof Error ? e.message : String(e)}` };
      }
    },
  };
}
