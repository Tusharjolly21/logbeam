import { REVENUE_PROVIDERS } from "@logbeam/sites";
import Link from "next/link";
import { Notice } from "@/components/card";
import { CodeBlock } from "@/components/code-block";
import { CodeIcon, CoinIcon, KeyIcon, SparkleIcon, TerminalIcon } from "@/components/icons";
import { CopyPrompt } from "@/components/install/copy-prompt";
import { AgentStack } from "@/components/install/parts";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow } from "@/components/settings/settings-ui";
import { settingsHref } from "@/components/shell/settings-nav";
import { getCurrentWorkspace } from "@/lib/auth";
import { revenueSetup } from "@/lib/install/setup-props";
import { revenueKeys } from "@/lib/revenue-keys";
import { revenueWebhooks } from "@/lib/revenue-webhooks";
import { connectedSummary, providerStatus, shortDate } from "@/lib/settings/revenue-view";
import { getSiteForPage } from "@/lib/sites";
import { collectorUrl } from "@/lib/sites-core";
import { PROVIDER_GUIDES } from "../payment-providers";
import { ProviderRow, type WebhookEndpoint } from "../provider-webhook-form";
import { RevenueByHand } from "../revenue-by-hand";
import { RevenueKeyRow } from "../revenue-key-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Revenue settings · LogBeam" };

/**
 * Revenue: payment providers that send purchases straight to LogBeam, the coding-agent prompt that ties each sale to
 * its visitor, and, for developers, the server key and the revenue API.
 */
export default async function RevenueSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const keyStatus = await revenueKeys().status(workspace.id, site.id);
  const revenueKey = keyStatus.ok && keyStatus.value ? { prefix: keyStatus.value.prefix, made: shortDate(keyStatus.value.createdAt.toISOString()) } : null;
  const collector = collectorUrl();
  const webhookService = revenueWebhooks();
  const connections = webhookService ? await webhookService.list(workspace.id, site.id) : null;
  const endpointFor = (provider: (typeof REVENUE_PROVIDERS)[number]): WebhookEndpoint | null => {
    const hit = connections?.ok ? connections.value.find((c) => c.provider === provider) : undefined;
    return hit ? { url: `${collector}/v1/webhooks/${provider}/${hit.webhookId}`, hasSecret: hit.hasSecret } : null;
  };
  const productMode = site.mode === "product";
  const setup = revenueSetup(site);
  const summary = connectedSummary(REVENUE_PROVIDERS.map((p) => providerStatus(endpointFor(p))));
  const general = (
    <Link href={settingsHref(site.id, "")} className="font-medium text-ink underline-offset-2 hover:underline">
      General
    </Link>
  );

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro icon={<CoinIcon width={18} height={18} />} title="Revenue" aside={<span className="text-xs text-muted">{summary}</span>}>
        See which sources, pages and visits lead to sales.
      </SettingsIntro>

      {!productMode ? (
        <Notice>Revenue needs Product mode, so each payment can be tied to the visitor who made it. Switch the tracking mode in {general} first.</Notice>
      ) : !webhookService ? (
        <Notice>
          Set <code>LOGBEAM_SECRETS_KEY</code> (32 random bytes in base64, the same value on the web app and the collector) to connect a payment provider.
        </Notice>
      ) : null}

      <SettingsGroup id="payments" title="Payment providers" hint="Once connected, payments and refunds arrive by themselves">
        {REVENUE_PROVIDERS.map((provider) => {
          const guide = PROVIDER_GUIDES[provider];
          return (
            <ProviderRow
              key={provider}
              siteId={site.id}
              provider={provider}
              name={guide.name}
              blurb={guide.blurb}
              events={guide.events}
              secretFrom={guide.secretFrom}
              endpoint={endpointFor(provider)}
              canEdit={canEdit}
              available={productMode && webhookService !== null}
            />
          );
        })}
      </SettingsGroup>

      <SettingsGroup
        title="Tie each sale to its visitor"
        footer={
          <>
            Setting up more than revenue?{" "}
            <Link href={setup.everythingHref} className="font-medium text-ink underline-offset-2 hover:underline">
              Set it all up in one prompt
            </Link>
          </>
        }
      >
        <SettingsRow
          icon={<RowTile><SparkleIcon width={16} height={16} /></RowTile>}
          title="Let your coding agent do it"
          hint="Paste the prompt into your agent. It adds the visitor id to your checkout."
          control={
            <>
              <span className="hidden md:flex">
                <AgentStack />
              </span>
              <CopyPrompt text={setup.prompt} />
            </>
          }
        />
        <DisclosureRow icon={<RowTile><CodeIcon width={16} height={16} /></RowTile>} title="Add it by hand" hint="The checkout code for your payment provider" label="Show code">
          <RevenueByHand guides={REVENUE_PROVIDERS.map((p) => ({ provider: p, name: PROVIDER_GUIDES[p].name, visitorNote: PROVIDER_GUIDES[p].visitorNote, checkout: PROVIDER_GUIDES[p].checkout }))} />
        </DisclosureRow>
      </SettingsGroup>

      <SettingsGroup title="For developers" hint="Send sales from your own server instead">
        {canEdit ? (
          <RevenueKeyRow siteId={site.id} existing={revenueKey} canEdit={canEdit} />
        ) : (
          <SettingsRow icon={<RowTile><KeyIcon width={16} height={16} /></RowTile>} title="Server key" hint="Owners, admins and members manage the server key." />
        )}
        <DisclosureRow icon={<RowTile><TerminalIcon width={16} height={16} /></RowTile>} title="Record a sale from your server" hint="One POST per purchase or refund, with the server key" label="Show example">
          <CodeBlock
            label="curl"
            text={`curl -X POST ${collector}/v1/revenue \\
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
          <p className="text-xs leading-relaxed text-muted">
            Read the visitor id in the browser with <code className="text-ink">logbeam(&quot;visitorId&quot;)</code> and send it to your server with the order. Amounts are in cents. Sending the same order again is safe: it is counted once. Record a refund with{" "}
            <code className="text-ink">&quot;type&quot;: &quot;refund&quot;</code> and the same <code className="text-ink">order_id</code> (add a <code className="text-ink">refund_id</code> when an order has several refunds).
          </p>
        </DisclosureRow>
      </SettingsGroup>
    </div>
  );
}
