/** JSON answer of a per-site read endpoint: the data, or an error that reveals nothing about other workspaces. */
export type SiteReadResponse<T> = { status: 200; body: T } | { status: 401 | 404 | 503; body: { error: string } };

export interface SiteReadAccess {
  /** Signed-in user id, or null when there is no valid session. */
  userId: string | null;
  /** Site the caller asked for. */
  siteId: string | null;
  /** Whether the signed-in user may read this site. */
  canRead: (siteId: string) => boolean | Promise<boolean>;
  /** True when anyone may read this site without an account: the public demo. */
  publicRead?: boolean;
}

/**
 * Framework-free core shared by the per-site API routes: session check, site access, then the read.
 * Store failures become a 503 with `unavailable` as the message; the cause is logged, never returned.
 */
export async function readForSite<T>(access: SiteReadAccess, read: (siteId: string) => Promise<T>, unavailable: string): Promise<SiteReadResponse<T>> {
  const open = access.publicRead === true && access.siteId != null;
  if (!open && !access.userId) return { status: 401, body: { error: "Not signed in" } };
  // 404 rather than 403, so the endpoint does not reveal which site ids exist.
  if (!access.siteId || (!open && !(await access.canRead(access.siteId)))) return { status: 404, body: { error: "Site not found" } };
  try {
    return { status: 200, body: await read(access.siteId) };
  } catch (e) {
    console.error(`site read failed (${unavailable})`, e);
    return { status: 503, body: { error: unavailable } };
  }
}
