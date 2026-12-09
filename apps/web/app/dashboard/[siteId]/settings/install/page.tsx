import { CodeIcon } from "@/components/icons";
import { InstallPanel } from "@/components/install/install-panel";
import { SectionTitle } from "@/components/section-title";
import { readInstallStatus } from "@/lib/install-status";
import { installSiteProps } from "@/lib/install/panel-props";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Install · LogBeam" };

/** The install steps, kept in settings for adding add-ons or checking the script later. */
export default async function InstallSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const installStatus = await readInstallStatus(site.id);
  return (
    <section className="card p-5 sm:p-6">
      <SectionTitle icon={<CodeIcon />}>Install</SectionTitle>
      <p className="mt-1 text-sm text-muted">Let your coding agent add LogBeam to {site.domain}. The prompt tells it where the script goes for your framework.</p>
      <InstallPanel {...installSiteProps(site, installStatus)} />
    </section>
  );
}
