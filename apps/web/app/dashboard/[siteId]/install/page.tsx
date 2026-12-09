import { InstallPanel } from "@/components/install/install-panel";
import { SiteIcon } from "@/components/site-icon";
import { readInstallStatus } from "@/lib/install-status";
import { installSiteProps } from "@/lib/install/panel-props";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { getSiteForPage } from "@/lib/sites";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up · LogBeam" };

/**
 * Where a new site lands, and where "Finish setup" points: the three install steps on their own, so the first thing
 * a new user sees is what to do, not an empty dashboard.
 */
export default async function InstallPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const status = await readInstallStatus(site.id);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-5 sm:p-7">
        <SiteIcon domain={site.domain} size={44} remote={remoteIconsEnabled()} />
        <h1 className="mt-4 font-display text-[1.5rem] font-semibold leading-tight tracking-tight">Add LogBeam to {site.domain}</h1>
        <p className="mt-1.5 text-sm text-muted">Three steps, about a minute. Your coding agent writes the code; you just paste a prompt.</p>
        <InstallPanel {...installSiteProps(site, status)} doneHref={`/dashboard/${site.id}`} />
      </div>
    </div>
  );
}
