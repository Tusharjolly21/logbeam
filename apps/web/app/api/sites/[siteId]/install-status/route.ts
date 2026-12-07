import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { getEventPresenceSource } from "@/lib/install-status";
import { handleInstallStatus } from "@/lib/install-status/handler";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";

/** GET /api/sites/<siteId>/install-status: whether the site has sent its first event yet. Polled by the install check. */
export async function GET(_request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const user = await currentUser();
  const res = await handleInstallStatus({
    userId: user?.id ?? null,
    siteId,
    // Only reached with a valid session, so getCurrentWorkspace does not redirect.
    canRead: async (id) => (await sites().get((await getCurrentWorkspace()).id, id)) != null,
    source: getEventPresenceSource,
    now: new Date(),
  });
  return Response.json(res.body, { status: res.status, headers: { "cache-control": "no-store" } });
}
