import { AppHeader, PageContainer } from "@/components/app-header";
import { Notice } from "@/components/card";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { siteLimit } from "@/lib/billing";
import { sites } from "@/lib/sites";
import { NewSiteForm } from "./new-site-form";
import { IconTile } from "@/components/icon-tile";
import { GlobeIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a site · LogBeam" };

export default async function NewSitePage() {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  const [existing, limit] = await Promise.all([sites().list(workspace.id), siteLimit(workspace.id)]);
  const full = existing.length >= limit;

  return (
    <>
      <AppHeader email={user.email}>
        <span className="text-sm font-medium">Add a site</span>
      </AppHeader>
      <PageContainer width="max-w-xl">
        <div className="card p-6 sm:p-8">
          <IconTile size="lg" tone="accent">
            <GlobeIcon />
          </IconTile>
          <h1 className="mt-4 font-display text-[1.75rem] font-semibold leading-tight tracking-tight">{existing.length ? "Add a site" : "Add your first site"}</h1>
          <p className="mt-1.5 text-sm text-muted">
            {existing.length} of {limit} sites used in {workspace.name}.
          </p>
          {workspace.role === "viewer" ? (
            <div className="mt-6">
              <Notice title="Viewers cannot add sites.">
                {existing.length ? "" : `There are no sites in ${workspace.name} yet. `}Ask an owner or admin of {workspace.name} to add one.
              </Notice>
            </div>
          ) : full ? (
            <div className="mt-6">
              <Notice tone="warning" title="Site limit reached.">
                You have reached your plan&apos;s limit of {limit} {limit === 1 ? "site" : "sites"}. Remove a site or upgrade to add more.
              </Notice>
            </div>
          ) : (
            <div className="mt-6">
              <NewSiteForm />
            </div>
          )}
        </div>
      </PageContainer>
    </>
  );
}
