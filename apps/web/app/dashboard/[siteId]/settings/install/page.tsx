import { CodeIcon } from "@/components/icons";
import { InstallPanel } from "@/components/install/install-panel";
import { SettingsIntro } from "@/components/settings/settings-ui";
import { readInstallStatus } from "@/lib/install-status";
import { installSiteProps } from "@/lib/install/panel-props";
import { suggestedFeatures } from "@/lib/install/feature-marks";
import { readFeatureMarks } from "@/lib/install/read-feature-marks";
import { parseFeatures } from "@/lib/install/setup-prompt";
import { readTagOutdated } from "@/lib/site-health";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Install · LogBeam" };

/**
 * The install steps, kept in settings for setting up more later. `?with=revenue` (from a feature page) opens the
 * picker with that feature already ticked; otherwise it opens with everything not set up yet ticked.
 */
export default async function InstallSettingsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ with?: string | string[] }> }) {
  const { siteId } = await params;
  const features = parseFeatures((await searchParams).with);
  const { site } = await getSiteForPage(siteId);
  const [installStatus, marks, tagOutdated] = await Promise.all([readInstallStatus(site.id), readFeatureMarks(site), readTagOutdated(site)]);
  return (
    <div className="pb-4">
      <SettingsIntro icon={<CodeIcon width={18} height={18} />} title="Install">
        Let your coding agent set up LogBeam on {site.domain}, everything you pick in one prompt.
      </SettingsIntro>
      <InstallPanel {...installSiteProps(site, installStatus)} initialFeatures={features.length ? features : suggestedFeatures(marks, site.mode === "product")} marks={marks} tagOutdated={tagOutdated} />
    </div>
  );
}
