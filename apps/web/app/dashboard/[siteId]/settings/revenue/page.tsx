import { REVENUE_PROVIDERS } from "@logbeam/sites";
import Link from "next/link";
import { BrandMark } from "@/components/brand-chip";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { CardIcon, CoinIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { settingsHref } from "@/components/shell/settings-nav";
import { getCurrentWorkspace } from "@/lib/auth";
import { revenueKeys } from "@/lib/revenue-keys";
import { revenueWebhooks } from "@/lib/revenue-webhooks";
import { getSiteForPage } from "@/lib/sites";
import { PROVIDER_GUIDES } from "../payment-providers";
import { ProviderWebhookForm, type WebhookEndpoint } from "../provider-webhook-form";
import { RevenueKeyForm } from "../revenue-key-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue settings · LogBeam" };

/** Revenue: the server key for the revenue API, and payment providers that send purchases straight to LogBeam. */
export default async function RevenueSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const keyStatus = await revenueKeys().status(workspace.id, site.id);
  const revenueKey = keyStatus.ok && keyStatus.value ? { prefix: keyStatus.value.prefix, createdAt: keyStatus.value.createdAt.toISOString() } : null;
  const collectorUrl = process.env.LOGBEAM_COLLECTOR_URL || "https://collect.logbeam.io";
  const webhookService = revenueWebhooks();
  const connections = webhookService ? await webhookService.list(workspace.id, site.id) : null;
  const endpointFor = (provider: (typeof REVENUE_PROVIDERS)[number]): WebhookEndpoint | null => {
    const hit = connections?.ok ? connections.value.find((c) => c.provider === provider) : undefined;
    return hit ? { url: `${collectorUrl}/v1/webhooks/${provider}/${hit.webhookId}`, hasSecret: hit.hasSecret } : null;
  };

  const section = "card p-5 sm:p-6";
  return (
    <>
      <section className={section}>
        <SectionTitle icon={<CoinIcon />}>Revenue</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Record purchases and refunds from your server, and LogBeam shows revenue and which visits led to it. The key is secret: keep it on your server, never in the browser.
        </p>
        {site.mode !== "product" && (
          <div className="mt-4">
            <Notice>Revenue needs Product mode, so a payment can be tied to the visitor who made it. Switch the tracking mode in <Link href={settingsHref(site.id, "")} className="font-medium text-ink underline-offset-2 hover:underline">General</Link> first.</Notice>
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
        <SectionTitle icon={<CardIcon />}>Payment providers</SectionTitle>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Let Dodo Payments, Stripe or Polar send purchases and refunds to LogBeam directly, instead of calling the revenue API from your server. Each delivery is checked with the endpoint&apos;s signing secret, which LogBeam stores encrypted.
        </p>
        {site.mode !== "product" ? (
          <div className="mt-4">
            <Notice>Payments need Product mode, so each one can be tied to the visitor who made it. Switch the tracking mode in <Link href={settingsHref(site.id, "")} className="font-medium text-ink underline-offset-2 hover:underline">General</Link> first.</Notice>
          </div>
        ) : !webhookService ? (
          <div className="mt-4">
            <Notice>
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

    </>
  );
}
