/** The focused setup page for a site: the three install steps, add-ons and adding it by hand. */
export function installPath(siteId: string): string {
  return `/dashboard/${encodeURIComponent(siteId)}/install`;
}
