/**
 * The link that stops one browser counting on a site, on any network: the tracker reads #logbeam=ignore from the
 * address and keeps the choice in that browser's storage; #logbeam=count undoes it. Safe for client components.
 */
export function ignoreLink(domain: string, flag: "ignore" | "count" = "ignore"): string {
  return `https://${domain}/#logbeam=${flag}`;
}
