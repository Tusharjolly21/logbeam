import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { getRealtimeSource } from "@/lib/realtime";
import { handleRealtime } from "@/lib/realtime/handler";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";

/** GET /api/sites/<siteId>/realtime: active visitors, where they are, and the live feed. Polled by the live view. */
export async function GET(_request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const user = await currentUser();
  const res = await handleRealtime({
    userId: user?.id ?? null,
    siteId,
    // Only reached with a valid session, so getCurrentWorkspace does not redirect.
    canRead: async (id) => (await sites().get((await getCurrentWorkspace()).id, id)) != null,
    source: getRealtimeSource,
    now: new Date(),
  });
  return Response.json(res.body, { status: res.status, headers: { "cache-control": "no-store" } });
}
