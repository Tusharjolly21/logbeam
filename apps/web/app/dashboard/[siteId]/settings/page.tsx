import { installSnippet, REVENUE_PROVIDERS, SHARE_CARDS } from "@logbeam/sites";
import { PageHeader } from "@/components/shell/page-header";
import Link from "next/link";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { InstallPanel } from "@/components/install/install-panel";
import { DOCS_HUB } from "@/lib/docs/seo";
import { siteUrl } from "@/lib/site-metadata";
import { getCurrentWorkspace } from "@/lib/auth";
import { readInstallStatus } from "@/lib/install-status";
import { addonScriptUrl, scriptUrl } from "@/lib/sites-core";
import { getSiteForPage } from "@/lib/sites";
import { revenueKeys } from "@/lib/revenue-keys";
import { shareLinks } from "@/lib/share-links";
import { RevenueKeyForm } from "./revenue-key-form";
import { PROVIDER_GUIDES } from "./payment-providers";
import { ProviderWebhookForm, type WebhookEndpoint } from "./provider-webhook-form";
import { revenueWebhooks } from "@/lib/revenue-webhooks";
import { CrawlerKeyForm } from "./crawler-key-form";
import { crawlerKeys } from "@/lib/crawler-keys";
import { ShareForm } from "./share-form";
import { ShareOptionsForm } from "./share-options-form";
import { DeleteSiteForm, SiteSettingsForm } from "./settings-forms";
import { BrandMark } from "@/components/brand-chip";
import { BellIcon, BotIcon, CardIcon, CodeIcon, CoinIcon, InboxIcon, LockIcon, ServerIcon, SettingsIcon, ShareIcon, ShieldIcon, SparkleIcon, TrashIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";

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
  const crawlerStatus = await crawlerKeys().status(workspace.id, site.id);
  const crawlerKey = crawlerStatus.ok && crawlerStatus.value ? { prefix: crawlerStatus.value.prefix, createdAt: crawlerStatus.value.createdAt.toISOString() } : null;
  const crawlerUrl = process.env.LOGBEAM_CRAWLER_URL || "https://crawl.logbeam.io";
  const collectorUrl = process.env.LOGBEAM_COLLECTOR_URL || "https://collect.logbeam.io";
  const webhookService = revenueWebhooks();
  const connections = webhookService ? await webhookService.list(workspace.id, site.id) : null;
  const endpointFor = (provider: (typeof REVENUE_PROVIDERS)[number]): WebhookEndpoint | null => {
    const hit = connections?.ok ? connections.value.find((c) => c.provider === provider) : undefined;
    return hit ? { url: `${collectorUrl}/v1/webhooks/${provider}/${hit.webhookId}`, hasSecret: hit.hasSecret } : null;
  };
  const share = await shareLinks().status(workspace.id, site.id);
  const shareLink = share.ok ? share.value : null;
  const shareToken = shareLink?.token ?? null;
  const installStatus = await readInstallStatus(site.id);

  const section = "card p-5 sm:p-6";
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings" />
      {created && (
        <Notice tone="good" title={`${site.domain} is added.`}>
          Copy the prompt below into your coding agent, then open your site. The check turns green as soon as the first visit arrives.
        </Notice>
      )}

      <section id="install" className={`${section} scroll-mt-24`}>
        <SectionTitle icon={<CodeIcon />} tone="blue">Install</SectionTitle>
        <p className="mt-1 text-sm text-muted">Let your coding agent add LogBeam to {site.domain}. The prompt tells it where the script goes for your framework.</p>
        <InstallPanel
          siteId={site.id}
          domain={site.domain}
          snippet={snippet}
          publicKey={site.publicKey}
          modeLabel={site.mode === "product" ? "Product mode" : "Private mode, no cookies"}
          addonSrc={{ vitals: addonScriptUrl("vitals"), scroll: addonScriptUrl("scroll") }}
          docsUrl={new URL(DOCS_HUB.path, siteUrl(process.env)).toString()}
          initialStatus={installStatus}
        />
      </section>

      <section className={section}>
        <SectionTitle icon={<SettingsIcon />}>Settings</SectionTitle>
        {canEdit ? (
          <SiteSettingsForm site={{ id: site.id, name: site.name, mode: site.mode, allowedOrigins: site.allowedOrigins.join("\n"), timezone: site.timezone }} />
        ) : (
          <p className="mt-2 text-sm text-muted">Viewers cannot change settings.</p>
        )}
      </section>

      <section className={section}>
        <SectionTitle icon={<CoinIcon />} tone="green">Revenue</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Record purchases and refunds from your server, and LogBeam shows revenue and which visits led to it. The key is secret: keep it on your server, never in the browser.
        </p>
        {site.mode !== "product" && (
          <div className="mt-4">
            <Notice tone="info">Revenue needs Product mode, so a payment can be tied to the visitor who made it. Switch the tracking mode above first.</Notice>
          </div>
        )}
        {canEdit ? <RevenueKeyForm siteId={site.id} existing={revenueKey} /> : <p className="mt-2 text-sm text-muted">Viewers cannot manage the revenue key.</p>}
        <p className="mt-5 text-sm font-medium">Record a purchase</p>
        <div className="mt-2">
          <CodeBlock
            label="curl"
            text={`curl -X POST ${collectorUrl}/v1/revenue \\
  -H "Authorization: Bearer $LOGBEAM_REVENUE_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"events":[{
    "type": "purchase",
    "order_id": "ord_1042",
    "amount_cents": 4900,
    "currency": "USD",
    "anonymous_id": "<the visitor's id from the browser>"
  }]}'`}
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Read the visitor id in the browser with <code className="text-ink">logbeam(&quot;visitorId&quot;)</code> and send it to your server with the order. Amounts are in cents. Sending the same order again is safe: it is counted once. Record a refund with{" "}
          <code className="text-ink">&quot;type&quot;: &quot;refund&quot;</code> and the same <code className="text-ink">order_id</code> (add a <code className="text-ink">refund_id</code> when an order has several refunds).
        </p>
      </section>

      <section id="payments" className={`${section} scroll-mt-24`}>
        <SectionTitle icon={<CardIcon />} tone="green">Payment providers</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Let Dodo Payments, Stripe or Polar send purchases and refunds to LogBeam directly, instead of calling the revenue API from your server. Each delivery is checked with the endpoint&apos;s signing secret, which LogBeam stores encrypted.
        </p>
        {site.mode !== "product" ? (
          <div className="mt-4">
            <Notice tone="info">Payments need Product mode, so each one can be tied to the visitor who made it. Switch the tracking mode above first.</Notice>
          </div>
        ) : !webhookService ? (
          <div className="mt-4">
            <Notice tone="info">
              Set <code>LOGBEAM_SECRETS_KEY</code> (32 random bytes in base64, the same value on the web app and the collector) to connect a payment provider.
            </Notice>
          </div>
        ) : null}
        {REVENUE_PROVIDERS.map((provider) => {
          const guide = PROVIDER_GUIDES[provider];
          return (
            <div key={provider} id={`payments-${provider}`} className="mt-6 scroll-mt-24 border-t border-line pt-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <BrandMark id={provider} size={16} />
                {guide.name}
              </h3>
              {site.mode === "product" && webhookService ? (
                canEdit ? (
                  <ProviderWebhookForm
                    siteId={site.id}
                    provider={provider}
                    name={guide.name}
                    events={guide.events}
                    secretFrom={guide.secretFrom}
                    endpoint={endpointFor(provider)}
                  />
                ) : (
                  <p className="mt-2 text-sm text-muted">Viewers cannot connect a payment provider.</p>
                )
              ) : null}
              <p className="mt-5 text-sm font-medium">Tie each payment to its visitor</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{guide.visitorNote}</p>
              <div className="mt-2">
                <CodeBlock label="Checkout" text={guide.checkout} />
              </div>
            </div>
          );
        })}
      </section>

      <section id="crawlers" className={`${section} scroll-mt-24`}>
        <SectionTitle icon={<BotIcon />} tone="orange">AI crawlers</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Crawlers such as GPTBot and ClaudeBot do not run the tracking script, so your server has to tell LogBeam about them. Send the requests you serve to the crawler endpoint with this key; LogBeam keeps only the ones from known AI crawlers and drops the query string. The key is secret: keep it on your server.
        </p>
        {canEdit ? <CrawlerKeyForm siteId={site.id} existing={crawlerKey} /> : <p className="mt-2 text-sm text-muted">Viewers cannot manage the crawler key.</p>}
        <p className="mt-5 text-sm font-medium">Report requests</p>
        <div className="mt-2">
          <CodeBlock
            label="curl"
            text={`curl -X POST ${crawlerUrl}/v1/crawlers \\
  -H "Authorization: Bearer $LOGBEAM_CRAWLER_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"requests":[{
    "url": "https://${site.domain}/pricing",
    "user_agent": "<the request's User-Agent header>",
    "status": 200
  }]}'`}
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Send up to 500 requests per call. Add <code className="text-ink">ts</code> (ISO time) when you report requests later than they happened; retries of the same request are counted once.
        </p>
      </section>

      <section id="import" className={`${section} flex scroll-mt-24 flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<InboxIcon />} tone="teal">Import data</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Bring your history over from Umami or PostHog, so reports start before LogBeam did.</p>
        </div>
        <Link href={`/dashboard/${site.id}/settings/import`} className="btn btn-sm">
          Import data
        </Link>
      </section>

      <section id="exclusions" className={`${section} flex scroll-mt-24 flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<ShieldIcon />} tone="green">Excluded traffic</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Leave out your own visits, an office network, a country, a staging host or private pages.</p>
        </div>
        <Link href={`/dashboard/${site.id}/settings/exclusions`} className="btn btn-sm">
          Manage rules
        </Link>
      </section>

      <section id="alerts" className={`${section} flex scroll-mt-24 flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<BellIcon />} tone="orange">Traffic alerts</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Get an email, a Slack message or a webhook when traffic spikes or suddenly drops.</p>
        </div>
        <Link href={`/dashboard/${site.id}/settings/alerts`} className="btn btn-sm">
          Manage alerts
        </Link>
      </section>

      <section id="warehouse" className={`${section} flex scroll-mt-24 flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<ServerIcon />} tone="blue">Warehouse export</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Copy every event to your own Cloudflare R2, Amazon S3 or Google Cloud bucket each night, ready for BigQuery or Snowflake.</p>
        </div>
        <Link href={`/dashboard/${site.id}/settings/warehouse`} className="btn btn-sm">
          Set up export
        </Link>
      </section>

      <section id="privacy" className={`${section} flex scroll-mt-24 flex-wrap items-center justify-between gap-4`}>
        <div className="max-w-xl">
          <SectionTitle icon={<LockIcon />} tone="purple">Privacy requests</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Download or delete everything stored about one person, for GDPR and CCPA requests.</p>
        </div>
        <Link href={`/dashboard/${site.id}/settings/privacy`} className="btn btn-sm">
          Handle a request
        </Link>
      </section>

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
          <SectionTitle icon={<SparkleIcon />} tone="purple">AI access</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">Ask Claude, Cursor or Codex about this site&apos;s traffic with a read-only token.</p>
        </div>
        <Link href="/settings/ai-access" className="btn btn-sm">
          Manage AI access
        </Link>
      </section>

      {(workspace.role === "owner" || workspace.role === "admin") && (
        <section className="card border-critical/30 p-5 sm:p-6">
          <SectionTitle icon={<TrashIcon />} tone="red">Delete site</SectionTitle>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            Removes {site.domain} from this workspace, stops accepting its events and permanently deletes the events already collected. This cannot be undone.
          </p>
          <DeleteSiteForm siteId={site.id} domain={site.domain} />
        </section>
      )}
    </div>
  );
}
