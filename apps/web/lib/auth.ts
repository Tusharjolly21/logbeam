import "server-only";
import type { User, Workspace } from "@logbeam/auth";
import { cache } from "react";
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

/**
 * The signed-in user and workspace for this request, looked up once however many components
 * ask (React cache is per request). Null when there is no valid session.
 */
export const currentSession = cache(async () => auth().service.resolveSession((await cookies()).get(SESSION_COOKIE)?.value));

export const currentUser = async (): Promise<User | null> => (await currentSession())?.user ?? null;
/** Use at the top of every protected page. Redirects to /login when there is no valid session. */
export const requireUser = async (): Promise<User> => (await currentSession())?.user ?? redirect("/login");
export const getCurrentWorkspace = async (): Promise<Workspace> => (await currentSession())?.workspace ?? redirect("/login");
