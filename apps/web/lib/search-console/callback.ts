import type { FinishResult } from "./service";

/** Where Google's answer lands: the site's Search Console settings with a ?google= note, or the dashboard when the state is not ours. */
export function callbackTarget(result: FinishResult): string {
  if (!result.siteId) return "/dashboard";
  const note = result.ok ? (result.property ? "connected" : "pick") : result.reason;
  return `/dashboard/${result.siteId}/settings/search-console?google=${note}`;
}
