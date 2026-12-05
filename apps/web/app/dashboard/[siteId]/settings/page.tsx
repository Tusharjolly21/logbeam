import { installSnippet } from "@logbeam/sites";
import Link from "next/link";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { CopyButton } from "@/components/copy-button";
import { getCurrentWorkspace } from "@/lib/auth";
import { scriptUrl } from "@/lib/sites-core";
import { getSiteForPage } from "@/lib/sites";
import { DeleteSiteForm, SiteSettingsForm } from "./settings-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Site settings · LogBeam" };

export default async function SiteSettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const created = (await searchParams).created === "1";
  const snippet = installSnippet(site, scriptUrl());
  const canEdit = workspace.role !== "viewer";

  const section = "card p-5 sm:p-6";
  const heading = "font-display text-base font-semibold tracking-tight";
  return (
    <div className="max-w-3xl space-y-5">
      {created && (
        <Notice tone="good" title={`${site.domain} is added.`}>
          Paste the snippet below into every page, then open your site: visits show up on the dashboard within a few seconds.
        </Notice>
      )}

      <section className={section}>
        <h2 className={heading}>Install</h2>
        <p className="mt-1 text-sm text-muted">
          Add this to the <code className="rounded bg-surface-0 px-1 py-0.5 text-[0.8rem] text-ink ring-1 ring-line">&lt;head&gt;</code> of every page on {site.domain}.
        </p>
        <div className="mt-4">
          <CodeBlock label="Tracking script" text={snippet} copyLabel="Copy snippet" />
        </div>
        <dl className="mt-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Project key</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <code className="truncate">{site.publicKey}</code>
            <CopyButton text={site.publicKey} />
          </dd>
          <dt className="text-muted">Mode</dt>
          <dd>{site.mode === "product" ? "Product (anonymous id in the browser)" : "Private (no cookies or storage)"}</dd>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-muted">The project key is public: it only lets the listed origins send events. It cannot read data.</p>
      </section>

      <section className={section}>
        <h2 className={heading}>Settings</h2>
        {canEdit ? (
          <SiteSettingsForm site={{ id: site.id, name: site.name, mode: site.mode, allowedOrigins: site.allowedOrigins.join("\n") }} />
        ) : (
          <p className="mt-2 text-sm text-muted">Viewers cannot change settings.</p>
        )}
      </section>

      <section className={`${section} flex flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <h2 className={heading}>AI access</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">Ask Claude, Cursor or Codex about this site&apos;s traffic with a read-only token.</p>
        </div>
        <Link href="/settings/ai-access" className="btn btn-sm">
          Manage AI access
        </Link>
      </section>

      {(workspace.role === "owner" || workspace.role === "admin") && (
        <section className="card border-critical/30 p-5 sm:p-6">
          <h2 className={heading}>Delete site</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Removes {site.domain} from this workspace and stops accepting its events. Events already collected stay in storage for now.
          </p>
          <DeleteSiteForm siteId={site.id} domain={site.domain} />
        </section>
      )}
    </div>
  );
}
