import { SHARE_CARDS } from "@logbeam/sites";
import Link from "next/link";
import { ShareIcon, SparkleIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { shareLinks } from "@/lib/share-links";
import { getSiteForPage } from "@/lib/sites";
import { ShareForm } from "../share-form";
import { ShareOptionsForm } from "../share-options-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Public link · LogBeam" };

/** The public share page of a site, and a pointer to AI access tokens. */
export default async function SharingSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const share = await shareLinks().status(workspace.id, site.id);
  const shareLink = share.ok ? share.value : null;
  const shareToken = shareLink?.token ?? null;

  const section = "card p-5 sm:p-6";
  return (
    <>
      <section className={section}>
        <SectionTitle icon={<ShareIcon />}>Public link</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          A page with this site&apos;s numbers and the LogBeam name on it, for your team, investors or a public &ldquo;open startup&rdquo; page. Choose what it shows, add a password, or embed it on your own site. It never shows individual visitors, goals, funnels or settings, and nobody can change anything.
        </p>
        {canEdit ? <ShareForm siteId={site.id} token={shareToken} /> : <p className="mt-2 text-sm text-muted">Viewers cannot manage the public link.</p>}
        {canEdit && shareLink && (
          <ShareOptionsForm siteId={site.id} view={{ token: shareLink.token, all: SHARE_CARDS, cards: shareLink.cards, hasPassword: shareLink.passwordHash !== null, embed: shareLink.embed }} />
        )}
      </section>

      <section className={`${section} flex flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<SparkleIcon />}>AI access</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Ask Claude, Cursor or Codex about this site&apos;s traffic with a read-only token.</p>
        </div>
        <Link href="/settings/ai-access" className="btn btn-sm">
          Manage AI access
        </Link>
      </section>

    </>
  );
}
