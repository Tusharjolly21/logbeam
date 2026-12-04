import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { readSessionToken, SESSION_COOKIE } from "./session";

/**
 * Single-admin login until accounts move to Postgres. Credentials come from env:
 * LOGBEAM_ADMIN_EMAIL, LOGBEAM_ADMIN_PASSWORD_HASH, LOGBEAM_SESSION_SECRET.
 */
export function authConfig() {
  const email = process.env.LOGBEAM_ADMIN_EMAIL?.trim().toLowerCase() ?? "";
  const passwordHash = process.env.LOGBEAM_ADMIN_PASSWORD_HASH ?? "";
  const secret = process.env.LOGBEAM_SESSION_SECRET ?? "";
  return { email, passwordHash, secret, configured: !!email && !!passwordHash && secret.length >= 32 };
}

export async function currentUser(): Promise<string | null> {
  const { secret, configured } = authConfig();
  if (!configured) return null;
  const jar = await cookies();
  return readSessionToken(jar.get(SESSION_COOKIE)?.value, secret);
}

/** Use at the top of every protected page. */
export async function requireUser(): Promise<string> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
