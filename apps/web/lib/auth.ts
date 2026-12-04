import "server-only";
import { createGuards } from "@logbeam/auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAuthFromEnv, SESSION_COOKIE, type AuthService } from "./auth-core";

// One service (and Postgres pool) per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamAuth?: { service: AuthService; persistent: boolean } };
export function auth() {
  g.__logbeamAuth ??= createAuthFromEnv();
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
