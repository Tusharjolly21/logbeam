import Link from "next/link";
import { WorkspaceShell } from "@/components/app-header";
import { Notice } from "@/components/card";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { siteLimit, workspaceBilling } from "@/lib/billing";
import { billingNotice } from "@/lib/billing-view";
import { sites } from "@/lib/sites";
import { NewSiteForm } from "./new-site-form";
import { GlobeTileMark } from "@/components/add-site-mark";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a site · LogBeam" };

export default async function NewSitePage() {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  const [existing, limit, billingStatus] = await Promise.all([sites().list(workspace.id), siteLimit(workspace.id), workspaceBilling(workspace.id)]);
  // On LogBeam Cloud a workspace without a plan starts with the free trial (card at checkout) before adding sites.
  const noPlan = billingStatus?.entitlement.source === "none" ? billingNotice(billingStatus, new Date()) : null;
  const full = !noPlan && existing.length >= limit;
  const heading = (
    <>
      <h1 className="mt-5 font-display text-[1.75rem] font-semibold leading-tight tracking-tight">{existing.length ? "Add a site" : "Add your first site"}</h1>
      <p className="mt-1.5 text-sm text-muted">
        {noPlan ? `${workspace.name} has no plan yet.` : `${existing.length} of ${limit} sites used in ${workspace.name}.`}
      </p>
    </>
  );

  return (
    <>
      <WorkspaceShell email={user.email} width="max-w-xl">
        <div className="card p-6 sm:p-8">
          {workspace.role === "viewer" || full || noPlan ? <GlobeTileMark /> : null}
          {workspace.role === "viewer" || full || noPlan ? heading : null}
          {noPlan && workspace.role !== "viewer" ? (
            <div className="mt-6">
              <Notice tone={noPlan.tone === "critical" ? "critical" : undefined} title={`${noPlan.title}.`}>
                {noPlan.body}
              </Notice>
              <Link href="/billing" className="btn btn-primary mt-5 w-full">
                {noPlan.action ?? "View plans"}
              </Link>
            </div>
          ) : workspace.role === "viewer" ? (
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
            <NewSiteForm heading={heading} />
          )}
        </div>
      </WorkspaceShell>
    </>
  );
}
