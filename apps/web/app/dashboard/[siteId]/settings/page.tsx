import { installSnippet } from "@logbeam/sites";
import Link from "next/link";
import { CopyButton } from "@/components/copy-button";
import { getCurrentWorkspace } from "@/lib/auth";
import { scriptUrl } from "@/lib/sites-core";
import { getSiteForPage } from "@/lib/sites";
import { revenueKeys } from "@/lib/revenue-keys";
import { shareLinks } from "@/lib/share-links";
import { RevenueKeyForm } from "./revenue-key-form";
import { ShareForm } from "./share-form";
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
  const keyStatus = await revenueKeys().status(workspace.id, site.id);
  const revenueKey = keyStatus.ok && keyStatus.value ? { prefix: keyStatus.value.prefix, createdAt: keyStatus.value.createdAt.toISOString() } : null;
  const collectorUrl = process.env.LOGBEAM_COLLECTOR_URL || "https://collect.logbeam.io";
  const share = await shareLinks().status(workspace.id, site.id);
  const shareToken = share.ok && share.value ? share.value.token : null;

  return (
    <div className="space-y-4">
      {created && (
        <div role="status" className="rounded-xl border border-good/40 bg-good/5 p-4 text-sm">
          <span className="font-medium">{site.domain} is added.</span> Paste the snippet below into every page, then open your site: visits show up on the
          dashboard within a few seconds.
        </div>
      )}

      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Install</h2>
          <CopyButton text={snippet} label="Copy snippet" />
        </div>
        <p className="mt-1 text-sm text-muted">
          Add this to the <code className="text-ink">&lt;head&gt;</code> of every page on {site.domain}.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-surface-0 p-3 text-xs leading-relaxed">
          <code>{snippet}</code>
        </pre>
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="text-muted">Project key</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <code className="truncate">{site.publicKey}</code>
            <CopyButton text={site.publicKey} />
          </dd>
          <dt className="text-muted">Mode</dt>
          <dd>{site.mode === "product" ? "Product (anonymous id in the browser)" : "Private (no cookies or storage)"}</dd>
        </dl>
        <p className="mt-3 text-xs text-muted">The project key is public: it only lets the listed origins send events. It cannot read data.</p>
      </section>

      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <h2 className="text-sm font-semibold">Settings</h2>
        {canEdit ? (
          <SiteSettingsForm site={{ id: site.id, name: site.name, mode: site.mode, allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone }} />
        ) : (
          <p className="mt-2 text-sm text-muted">Viewers cannot change settings.</p>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <h2 className="text-sm font-semibold">Revenue</h2>
        <p className="mt-1 text-sm text-muted">
          Record purchases and refunds from your server, and LogBeam shows revenue and which visits led to it. The key is secret: keep it on your server, never in the browser.
        </p>
        {site.mode !== "product" && (
          <p className="mt-2 rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm">
            Revenue needs Product mode, so a payment can be tied to the visitor who made it. Switch the tracking mode above first.
          </p>
        )}
        {canEdit ? <RevenueKeyForm siteId={site.id} existing={revenueKey} /> : <p className="mt-2 text-sm text-muted">Viewers cannot manage the revenue key.</p>}
        <p className="mt-4 text-sm font-medium">Record a purchase</p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-surface-0 p-3 text-xs leading-relaxed">
          <code>{`curl -X POST ${collectorUrl}/v1/revenue \\
  -H "Authorization: Bearer $LOGBEAM_REVENUE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"events":[{
    "type": "purchase",
    "order_id": "ord_1042",
    "amount_cents": 4900,
    "currency": "USD",
    "anonymous_id": "<the visitor's id from the browser>"
  }]}'`}</code>
        </pre>
        <p className="mt-2 text-xs text-muted">
          Read the visitor id in the browser with <code className="text-ink">logbeam(&quot;visitorId&quot;)</code> and send it to your server with the order. Amounts are in cents. Sending the same order again is safe: it is counted once. Record a refund with{" "}
          <code className="text-ink">&quot;type&quot;: &quot;refund&quot;</code> and the same <code className="text-ink">order_id</code> (add a <code className="text-ink">refund_id</code> when an order has several refunds).
        </p>
      </section>

      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <h2 className="text-sm font-semibold">Public link</h2>
        <p className="mt-1 text-sm text-muted">
          Anyone with the link can see this site&apos;s overview: visitors, pages, sources, countries, events and active times. They cannot see individual visitors, goals, funnels or settings, and cannot change anything.
        </p>
        {canEdit ? <ShareForm siteId={site.id} token={shareToken} /> : <p className="mt-2 text-sm text-muted">Viewers cannot manage the public link.</p>}
      </section>

      <section className="rounded-xl border border-line bg-surface-1 p-5">
        <h2 className="text-sm font-semibold">AI access</h2>
        <p className="mt-1 text-sm text-muted">
          Ask Claude, Cursor or Codex about this site&apos;s traffic with a read-only token.{" "}
          <Link href="/settings/ai-access" className="text-accent hover:underline">
            Manage AI access
          </Link>
        </p>
      </section>

      {(workspace.role === "owner" || workspace.role === "admin") && (
        <section className="rounded-xl border border-critical/30 bg-surface-1 p-5">
          <h2 className="text-sm font-semibold">Delete site</h2>
          <p className="mt-1 text-sm text-muted">
            Removes {site.domain} from this workspace and stops accepting its events. Events already collected stay in storage for now.
          </p>
          <DeleteSiteForm siteId={site.id} domain={site.domain} />
        </section>
      )}
    </div>
  );
}
