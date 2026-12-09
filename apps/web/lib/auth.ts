import "server-only";
import type { User, Workspace } from "@logbeam/auth";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAuthFromEnv, SESSION_COOKIE } from "./auth-core";
import { createAuthNotifier, emailBaseUrl } from "./auth-emails";
import { CONFIRM_EMAIL_PATH, mustConfirmEmail } from "./email-confirmation";
import { mail } from "./mail";

// One service (and Postgres pool) per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamAuth?: ReturnType<typeof createAuthFromEnv> };
export function auth() {
  if (!g.__logbeamAuth) {
    const { mailer, replyTo } = mail();
    g.__logbeamAuth = createAuthFromEnv(process.env, createAuthNotifier({ mailer, replyTo, baseUrl: () => emailBaseUrl(process.env) }));
  }
  return g.__logbeamAuth;
}

/**
 * The signed-in user and workspace for this request, looked up once however many components
 * ask (React cache is per request). Null when there is no valid session.
 */
export const currentSession = cache(async () => auth().service.resolveSession((await cookies()).get(SESSION_COOKIE)?.value));

export const currentUser = async (): Promise<User | null> => (await currentSession())?.user ?? null;
/** The signed-in user, or /login. Does not ask for a confirmed address: account pages and sign-out use it. */
export const requireUser = async (): Promise<User> => (await currentSession())?.user ?? redirect("/login");

/** Sends a user who has not confirmed their address yet to the "check your inbox" page. */
export function confirmEmailFirst(user: User): void {
  if (mustConfirmEmail(user, mail().delivers)) redirect(CONFIRM_EMAIL_PATH);
}

/**
 * The workspace for this request, for anything that uses the product: every site, report, setting and
 * billing page and action goes through here. /login without a session, the confirm-email page until the
 * address is confirmed.
 */
export const getCurrentWorkspace = async (): Promise<Workspace> => {
  const session = (await currentSession()) ?? redirect("/login");
  confirmEmailFirst(session.user);
  return session.workspace;
};
