import type { SetupFeature } from "./setup-prompt";

/** The focused setup page for a site: the three install steps, add-ons and adding it by hand. */
export function installPath(siteId: string): string {
  return `/dashboard/${encodeURIComponent(siteId)}/install`;
}

/** Site settings > Install with `feature` already picked: a feature page's "set up more in one prompt" link. */
export function setupEverythingPath(siteId: string, feature: SetupFeature): string {
  return `/dashboard/${encodeURIComponent(siteId)}/settings/install?with=${encodeURIComponent(feature)}#setup-everything`;
}
