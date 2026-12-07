import "server-only";
import { mailerFromEnv, type MailerRuntime } from "@logbeam/mailer";

// One mailer per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamMail?: MailerRuntime };

/** The configured mailer (Resend, SMTP, or the server log when neither is set). See packages/mailer/README.md. */
export function mail(): MailerRuntime {
  g.__logbeamMail ??= mailerFromEnv(process.env);
  return g.__logbeamMail;
}
