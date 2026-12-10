import { cookies } from "next/headers";
import { dismissCookieName, isDismissed, readSiteHealth, type HealthSiteInfo } from "@/lib/site-health";
import { DismissibleSiteHealthNotice } from "./site-health-dismiss";

/**
 * Tells the owner, on every page of the site, when its visits are not being counted (and why), or when a Product
 * mode tag still sends no visitor ids. Renders nothing when all is well, when health cannot be read, or when the owner
 * closed this same notice (a new problem shows again).
 */
export async function SiteHealthBanner({ site }: { site: HealthSiteInfo }) {
  const notice = await readSiteHealth(site);
  if (!notice) return null;
  if (isDismissed((await cookies()).get(dismissCookieName(site.id))?.value, notice.key)) return null;
  return <DismissibleSiteHealthNotice siteId={site.id} notice={notice} />;
}
