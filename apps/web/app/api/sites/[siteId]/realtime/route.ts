import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { isPublicDemo } from "@/lib/demo/public-demo";
import { getRealtimeSource } from "@/lib/realtime";
import { handleRealtime } from "@/lib/realtime/handler";
import { sites } from "@/lib/sites";

export const dynamic = "force-dynamic";

/**
 * GET /api/sites/<siteId>/realtime: active visitors, where they are, and the live feed. Polled by the live view.
 * With ?count=1 it answers `{ now, visitors }` only, for the "online" pill, and reads as little as possible.
 */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const user = await currentUser();
  const countOnly = new URL(request.url).searchParams.get("count") === "1";
  const res = await handleRealtime({
    userId: user?.id ?? null,
    siteId,
    // Only reached with a valid session (the public demo skips it), so getCurrentWorkspace does not redirect.
    canRead: async (id) => (await sites().get((await getCurrentWorkspace()).id, id)) != null,
    publicRead: isPublicDemo(siteId),
    source: getRealtimeSource,
    now: new Date(),
    options: countOnly ? { pageLimit: 1, feedLimit: 1 } : undefined,
  });
  const body = countOnly && res.status === 200 ? { now: res.body.now, visitors: res.body.visitors } : res.body;
  return Response.json(body, { status: res.status, headers: { "cache-control": "no-store" } });
}
