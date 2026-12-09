"use client";

import { useParams, usePathname } from "next/navigation";
import { OnlineNow } from "../online-now";

/** Pages that already show who is online, or are not about traffic. */
const HIDDEN = ["/realtime", "/settings", "/install"];

/** Whether the online pill belongs in the header of `pathname`, a page of site `siteId`. */
export function showsLiveBadge(pathname: string, siteId: string): boolean {
  const base = `/dashboard/${siteId}`;
  if (pathname !== base && !pathname.startsWith(`${base}/`)) return false;
  const rest = pathname.slice(base.length);
  return !HIDDEN.some((h) => rest === h || rest.startsWith(`${h}/`));
}

/** The online pill for the site being shown, beside the page title. Nothing on workspace pages. */
export function LiveBadge() {
  const { siteId } = useParams<{ siteId?: string }>();
  const pathname = usePathname();
  if (!siteId || !showsLiveBadge(pathname, siteId)) return null;
  return <OnlineNow siteId={siteId} />;
}
