import { InstallPanel } from "@/components/install/install-panel";
import { SiteIcon } from "@/components/site-icon";
import { readInstallStatus } from "@/lib/install-status";
import { installSiteProps } from "@/lib/install/panel-props";
import { readFeatureMarks } from "@/lib/install/read-feature-marks";
import { suggestedFeatures } from "@/lib/install/feature-marks";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { getSiteForPage } from "@/lib/sites";
import { redirect } from "next/navigation";
import { PUBLIC_DEMO_PATH } from "@/lib/demo/public-demo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up · LogBeam" };

/**
 * Where a new site lands, and where "Finish setup" points: the three install steps on their own, so the first thing
 * a new user sees is what to do, not an empty dashboard.
 */
export default async function InstallPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, demo } = await getSiteForPage(siteId);
  // The public demo is already "installed": there is nothing to set up.
  if (demo) redirect(PUBLIC_DEMO_PATH);
  const [status, marks] = await Promise.all([readInstallStatus(site.id), readFeatureMarks(site)]);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-5 sm:p-7">
        <SiteIcon domain={site.domain} size={44} remote={remoteIconsEnabled()} />
        <h1 className="mt-4 font-display text-[1.5rem] font-semibold leading-tight tracking-tight">Add LogBeam to <span className="inline-block max-w-full break-all">{site.domain}</span></h1>
        <p className="mt-1.5 text-sm text-muted">Three steps, about a minute. Your coding agent writes the code; you just paste a prompt.</p>
        <InstallPanel
          {...installSiteProps(site, status)}
          doneHref={`/dashboard/${site.id}`}
          marks={marks}
          initialFeatures={suggestedFeatures(marks, status?.state === "live")}
        />
      </div>
    </div>
  );
}
