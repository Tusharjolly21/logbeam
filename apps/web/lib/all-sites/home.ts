/**
 * Where `/dashboard` takes a signed-in user: with no site, to add one; with one, straight to it;
 * with two or more, to the All websites page.
 */
export type DashboardHome = { kind: "add-site" } | { kind: "site"; siteId: string } | { kind: "all-sites" };

export function dashboardHome(sites: readonly { id: string }[]): DashboardHome {
  if (sites.length === 0) return { kind: "add-site" };
  if (sites.length === 1) return { kind: "site", siteId: sites[0]!.id };
  return { kind: "all-sites" };
}
