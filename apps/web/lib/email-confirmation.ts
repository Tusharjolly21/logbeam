import type { User } from "@logbeam/auth";

/** Where a signed-in user who still has to confirm their address is sent. The emailed link lands there too. */
export const CONFIRM_EMAIL_PATH = "/verify-email";

/**
 * Whether this user has to confirm their address before using LogBeam (adding sites, reading reports,
 * inviting people, connecting AI tools). Only when this server really sends email: a self-hosted copy with
 * no mailer prints links to its log instead, and must never lock its own users out. Invited people are
 * confirmed when they join, because the invitation reached their inbox.
 */
export function mustConfirmEmail(user: Pick<User, "emailVerifiedAt">, mailDelivers: boolean): boolean {
  return mailDelivers && !user.emailVerifiedAt;
}
