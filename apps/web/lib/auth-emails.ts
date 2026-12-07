import type { AuthNotifier, User } from "@logbeam/auth";
import { renderEmail, type EmailMessage, type Mailer } from "@logbeam/mailer";
import { emailLogo } from "./brand/files";

type Env = Record<string, string | undefined>;

/**
 * Base URL for links inside emails. Production must set LOGBEAM_APP_URL: an email is built away from any
 * trustworthy request, and taking the Host header would let an attacker point reset links at their own site.
 */
export function emailBaseUrl(env: Env): string {
  if (env.LOGBEAM_APP_URL) return env.LOGBEAM_APP_URL.replace(/\/+$/, "");
  if (env.NODE_ENV === "production") throw new Error("Set LOGBEAM_APP_URL (e.g. https://app.logbeam.io) so emails can link back to the app");
  return "http://localhost:3000";
}

export interface AuthEmailDeps {
  mailer: Mailer;
  /** A function is resolved per email, so a missing LOGBEAM_APP_URL fails that email, not every login. */
  baseUrl: string | (() => string);
  replyTo?: string;
}

/** The app's base URL, resolving the per-email function form. */
export const resolveBaseUrl = (baseUrl: AuthEmailDeps["baseUrl"]): string => (typeof baseUrl === "function" ? baseUrl() : baseUrl);

/** A link into the app carrying an emailed token: `${base}${path}?token=...`. */
export function tokenLink(baseUrl: AuthEmailDeps["baseUrl"], path: string, token: string): string {
  return `${resolveBaseUrl(baseUrl)}${path}?token=${encodeURIComponent(token)}`;
}

/** Sends one email, throwing (after logging the reason for operators) when the provider refuses it. */
export function createSender({ mailer, replyTo }: Pick<AuthEmailDeps, "mailer" | "replyTo">) {
  return async function send(m: EmailMessage): Promise<void> {
    const r = await mailer.send(replyTo ? { ...m, replyTo } : m);
    if (!r.ok) {
      // The services turn this into a generic "could not send" for the user; operators need the reason.
      console.error(`[mail] ${m.category} email not sent: ${r.error}: ${r.message}`);
      throw new Error(`${m.category} email not sent (${r.error}): ${r.message}`);
    }
  };
}

/** The emails behind password reset and email verification, sent through any Mailer. */
export function createAuthNotifier({ mailer, baseUrl, replyTo }: AuthEmailDeps): AuthNotifier {
  const link = (path: string, token: string) => tokenLink(baseUrl, path, token);
  const send = createSender({ mailer, replyTo });

  return {
    async passwordReset(user: User, token: string) {
      const body = renderEmail({
        heading: "Reset your password",
        paragraphs: [`Someone asked to reset the password of the LogBeam account for ${user.email}.`, "If that was you, choose a new password below."],
        action: { label: "Choose a new password", url: link("/reset-password", token) },
        footnote: "The link works once and expires in 1 hour. Resetting signs you out on every device. If you did not ask for this, ignore this email: your password stays the same.",
        logo: emailLogo(resolveBaseUrl(baseUrl)),
      });
      await send({ to: user.email, subject: "Reset your LogBeam password", category: "password_reset", ...body });
    },

    async emailVerification(user: User, token: string) {
      const body = renderEmail({
        heading: "Confirm your email",
        paragraphs: [`Confirm that ${user.email} is your address, so we can send you password resets and usage alerts.`],
        action: { label: "Confirm email", url: link("/verify-email", token) },
        footnote: "The link expires in 24 hours. If you did not create a LogBeam account, ignore this email.",
        logo: emailLogo(resolveBaseUrl(baseUrl)),
      });
      await send({ to: user.email, subject: "Confirm your email for LogBeam", category: "email_verification", ...body });
    },
  };
}
