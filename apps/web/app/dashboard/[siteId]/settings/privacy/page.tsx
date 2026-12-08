import Link from "next/link";
import { LockIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { parseSubject } from "@/lib/privacy";
import { getSiteForPage } from "@/lib/sites";
import { PrivacyRequestForm } from "./privacy-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy requests · LogBeam" };

/** ?kind=visitor&id=… prefills the form, so other pages (a visitor's profile) can link straight here. */
export default async function PrivacyPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ kind?: string; id?: string }> }) {
  const { siteId } = await params;
  const query = await searchParams;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canHandle = workspace.role === "owner" || workspace.role === "admin";
  const prefill = parseSubject(query.kind, query.id);

  return (
    <div className="max-w-3xl space-y-5">
      <Link href={`/dashboard/${site.id}/settings`} className="text-sm text-muted hover:text-ink">
        ← Site settings
      </Link>

      <section className="card p-5 sm:p-6">
        <SectionTitle icon={<LockIcon />} tone="purple">Privacy requests</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          When someone asks what {site.domain} keeps about them, or asks you to erase it (GDPR, CCPA), find them by your own user id or by their anonymous id, then hand them a copy or delete it. LogBeam stores no names or emails unless your site sends them as traits with identify.
        </p>
        {canHandle ? (
          <PrivacyRequestForm siteId={site.id} initialKind={prefill?.kind ?? "user"} initialId={prefill?.id ?? ""} />
        ) : (
          <p className="mt-3 text-sm text-muted">Only owners and admins can handle privacy requests.</p>
        )}
      </section>

      <p className="px-1 text-xs leading-relaxed text-muted">Access tokens can never delete data; deleting happens only here.</p>
    </div>
  );
}
