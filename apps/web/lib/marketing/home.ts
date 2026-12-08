/** Where a visit to "/" goes: signed-in people straight to their dashboard, everyone else to the landing page. */
export type HomeRoute = "dashboard" | "landing";

/**
 * Decides the home route without making the landing page depend on the account database: with no
 * session cookie nothing is looked up, and if the lookup fails the visitor still gets the landing
 * page rather than an error.
 */
export async function homeRoute(hasSessionCookie: boolean, resolveSession: () => Promise<unknown>): Promise<HomeRoute> {
  if (!hasSessionCookie) return "landing";
  try {
    return (await resolveSession()) ? "dashboard" : "landing";
  } catch {
    return "landing";
  }
}
