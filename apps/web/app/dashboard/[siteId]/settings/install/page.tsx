import { CodeIcon } from "@/components/icons";
import { InstallPanel } from "@/components/install/install-panel";
import { SectionTitle } from "@/components/section-title";
import { readInstallStatus } from "@/lib/install-status";
import { installSiteProps } from "@/lib/install/panel-props";
import { parseFeatures } from "@/lib/install/setup-prompt";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Install · LogBeam" };

/**
 * The install steps, kept in settings for setting up more later. `?with=revenue` (from a feature page) opens the
 * picker with that feature already ticked.
 */
export default async function InstallSettingsPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ with?: string | string[] }> }) {
  const { siteId } = await params;
  const features = parseFeatures((await searchParams).with);
  const { site } = await getSiteForPage(siteId);
  const installStatus = await readInstallStatus(site.id);
  return (
    <section className="card p-5 sm:p-6">
      <SectionTitle icon={<CodeIcon />}>Install</SectionTitle>
      <p className="mt-1 text-sm text-muted">Let your coding agent set up LogBeam on {site.domain}. Pick what you want below and copy one prompt for all of it.</p>
      <InstallPanel {...installSiteProps(site, installStatus)} initialFeatures={features} />
    </section>
  );
}
