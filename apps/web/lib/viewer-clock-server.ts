import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { BROWSER_ZONE_COOKIE, CLOCK_COOKIE, parseBrowserZone, parseClockChoice, resolveClock, type ViewerClock } from "./viewer-clock";

/** The clock this request's viewer reads times in, for a site whose days start in `siteZone`. */
export const viewerClock = cache(async (siteZone: string): Promise<ViewerClock> => {
  const jar = await cookies();
  return resolveClock(parseClockChoice(jar.get(CLOCK_COOKIE)?.value), siteZone || "UTC", parseBrowserZone(jar.get(BROWSER_ZONE_COOKIE)?.value));
});
