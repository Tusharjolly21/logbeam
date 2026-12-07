import "server-only";
import { createGuards } from "@logbeam/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAuthFromEnv, SESSION_COOKIE } from "./auth-core";
import { createAuthNotifier, emailBaseUrl } from "./auth-emails";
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

const guards = () =>
  createGuards({
    service: auth().service,
    getToken: async () => (await cookies()).get(SESSION_COOKIE)?.value,
    redirectToLogin: () => redirect("/login"),
  });

export const currentUser = () => guards().currentUser();
/** Use at the top of every protected page. Redirects to /login when there is no valid session. */
export const requireUser = () => guards().requireUser();
export const getCurrentWorkspace = () => guards().getCurrentWorkspace();
