import { ImageResponse } from "next/og";
import { currentUser, getCurrentWorkspace } from "@/lib/auth";
import { isPublicDemo, PUBLIC_DEMO_SITE } from "@/lib/demo/public-demo";
import { remoteIconsEnabled, fetchFavicon } from "@/lib/icons/fetch";
import { CardShotImage } from "@/lib/og/card-shot";
import { ogFonts } from "@/lib/og/fonts";
import { resolveRange } from "@/lib/range";
import { getFunnelStore } from "@/lib/funnels";
import { getGoalStore } from "@/lib/goals";
import { getRealtimeSource } from "@/lib/realtime";
import { handleShareImage } from "@/lib/share-card/handler";
import { resolveImages } from "@/lib/share-card/images";
import { logoFiles } from "@/lib/share-card/logo-files";
import { SHARE_SIZES } from "@/lib/share-card/options";
import { sites } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";

/**
 * GET /api/sites/<siteId>/share-image?card=countries&tab=city&size=tall&hide=1&range=…: one dashboard card or report
 * page (realtime, revenue, goals, funnels, returning) as a branded PNG to post on social media (lib/share-card). Any workspace member, viewers included.
 */
export async function GET(request: Request, { params }: { params: Promise<{ siteId: string }> }): Promise<Response> {
  const { siteId } = await params;
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const user = await currentUser();
  return handleShareImage({
    userId: user?.id ?? null,
    siteId,
    // Only reached with a valid session, so getCurrentWorkspace does not redirect.
    findSite: async (id) => sites().get((await getCurrentWorkspace()).id, id),
    publicSite: isPublicDemo(siteId) ? PUBLIC_DEMO_SITE : null,
    stats: getStatsSource,
    realtime: getRealtimeSource,
    goals: getGoalStore,
    funnels: getFunnelStore,
    query,
    range: (timeZone) => resolveRange(query, new Date(), timeZone),
    now: new Date(),
    render: async (shot, size) => {
      const images = await resolveImages(shot, { logos: logoFiles, favicon: remoteIconsEnabled() ? (d) => fetchFavicon(d) : null, dark: true });
      return new ImageResponse(<CardShotImage shot={shot} images={images} size={size} />, { ...SHARE_SIZES[size], fonts: ogFonts() });
    },
  });
}
