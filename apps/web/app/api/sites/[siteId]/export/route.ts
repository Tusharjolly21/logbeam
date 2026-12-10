import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { isPublicDemo, PUBLIC_DEMO_SITE } from "@/lib/demo/public-demo";
import { handleExport } from "@/lib/export/handler";
import { resolveRange } from "@/lib/range";
import { sites } from "@/lib/sites";
import { getStatsSource, parseFilters } from "@/lib/stats";

export const dynamic = "force-dynamic";

/**
 * GET /api/sites/<siteId>/export?range=…&<filters>: the overview's reports as a ZIP of CSV files, for
 * the same range and filters as the page the link is on. Any workspace member, viewers included.
 */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const user = await currentUser();
  return handleExport({
    userId: user?.id ?? null,
    siteId,
    // Only reached with a valid session, so getCurrentWorkspace does not redirect.
    findSite: async (id) => sites().get((await getCurrentWorkspace()).id, id),
    publicSite: isPublicDemo(siteId) ? PUBLIC_DEMO_SITE : null,
    stats: getStatsSource,
    range: (timeZone) => resolveRange(query, new Date(), timeZone),
    filters: parseFilters(query),
    now: new Date(),
  });
}
