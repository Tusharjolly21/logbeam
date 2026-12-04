import Link from "next/link";
import { getCurrentWorkspace, requireUser } from "@/lib/auth";
import { siteLimit } from "@/lib/sites-core";
import { sites } from "@/lib/sites";
import { NewSiteForm } from "./new-site-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add a site · LogBeam" };

export default async function NewSitePage() {
  await requireUser();
  const workspace = await getCurrentWorkspace();
  const [existing, limit] = await Promise.all([sites().list(workspace.id), siteLimit(workspace.id)]);
  const full = existing.length >= limit;

  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <span className="text-lg font-semibold tracking-tight">LogBeam</span>
        {existing.length > 0 && (
          <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
            Back to dashboard
          </Link>
        )}
      </div>
      <div className="rounded-xl border border-line bg-surface-1 p-6 sm:p-8">
        <h1 className="text-lg font-semibold">{existing.length ? "Add a site" : "Add your first site"}</h1>
        <p className="mt-1 text-sm text-muted">
          {existing.length} of {limit} sites used in {workspace.name}.
        </p>
        {full ? (
          <p className="mt-6 rounded-md border border-line bg-surface-0 p-4 text-sm">
            You have reached your plan&apos;s limit of {limit} {limit === 1 ? "site" : "sites"}. Remove a site or upgrade to add more.
          </p>
        ) : (
          <div className="mt-6">
            <NewSiteForm />
          </div>
        )}
      </div>
    </main>
  );
}
