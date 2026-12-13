/**
 * Who may open the owner's admin area (/admin): the LogBeam operator, never a customer. The list comes from the
 * LOGBEAM_ADMIN_EMAILS setting on the server (comma separated sign-in emails), so no address is in the code or the
 * public repository. With the setting missing, nobody gets in: the area does not exist for anyone.
 */
export const ADMIN_EMAILS_SETTING = "LOGBEAM_ADMIN_EMAILS";

/** At most this many addresses are read: the area is for the people who run LogBeam, not a team list. */
const MAX_ADMINS = 10;

/** The admin addresses from the setting, lower-cased and trimmed. Anything that is not an address is skipped. */
export function adminEmails(
  env: Record<string, string | undefined>,
): ReadonlySet<string> {
  const raw = env[ADMIN_EMAILS_SETTING] ?? "";
  const emails = raw
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  return new Set(emails.slice(0, MAX_ADMINS));
}

/**
 * Whether this signed-in person may see the admin area: their address is on the list AND they have proved they own
 * it (clicked a confirmation or reset link). The second half matters: without it, anyone who signed up first with
 * an address on the list, before its owner did, would get in.
 */
export function isAdmin(
  user: { email: string; emailVerifiedAt: Date | null } | null | undefined,
  env: Record<string, string | undefined>,
): boolean {
  if (!user || !user.emailVerifiedAt) return false;
  return adminEmails(env).has(user.email.trim().toLowerCase());
}
