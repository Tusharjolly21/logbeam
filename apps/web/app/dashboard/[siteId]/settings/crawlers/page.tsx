import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { ArrowRightIcon, BotIcon, CodeIcon, TerminalIcon } from "@/components/icons";
import { CopyPrompt } from "@/components/install/copy-prompt";
import { AgentStack } from "@/components/install/parts";
import { DisclosureRow } from "@/components/settings/disclosure-row";
import { LogoStack } from "@/components/settings/logo-stack";
import { RowTile, SettingsGroup, SettingsIntro, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { KeyIcon } from "@/components/icons";
import { getCurrentWorkspace } from "@/lib/auth";
import { crawlerKeys } from "@/lib/crawler-keys";
import { readCrawlerSetup } from "@/lib/crawlers/setup";
import { crawlerStatus } from "@/lib/settings/crawler-view";
import { crawlersSetup } from "@/lib/install/setup-props";
import { shortDate } from "@/lib/settings/revenue-view";
import { crawlerUrl as crawlerEndpoint } from "@/lib/sites-core";
import { getSiteForPage } from "@/lib/sites";
import { CrawlerKeyRow } from "../crawler-key-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI crawler settings · LogBeam" };

/** The AI companies whose crawlers LogBeam names, shown as the page's logos. */
const CRAWLER_MARKS = [
  { name: "OpenAI (GPTBot)", mark: "chatgpt" },
  { name: "Anthropic (ClaudeBot)", mark: "anthropic" },
  { name: "Perplexity", mark: "perplexity" },
  { name: "Google", mark: "google" },
  { name: "Meta", mark: "meta" },
  { name: "Apple", mark: "apple" },
] as const;

/** AI crawlers: let a coding agent add the server-side reporter, or add it by hand, and the server key it uses. */
export default async function CrawlerSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const [keyStatus, setupState] = await Promise.all([crawlerKeys().status(workspace.id, site.id), readCrawlerSetup(site)]);
  const crawlerKey = keyStatus.ok && keyStatus.value ? { prefix: keyStatus.value.prefix, made: shortDate(keyStatus.value.createdAt.toISOString()) } : null;
  const status = crawlerStatus(setupState);
  const crawlerUrl = crawlerEndpoint();
  const setup = crawlersSetup(site);

  return (
    <div className="space-y-7 pb-4">
      <SettingsIntro
        icon={<BotIcon width={18} height={18} />}
        title="AI crawlers"
        aside={
          <span className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
            {status && <StatusPill tone={status.tone}>{status.label}</StatusPill>}
            <Link href={`/dashboard/${site.id}/crawlers`} className="btn btn-sm gap-1">
              Open report <ArrowRightIcon width={14} height={14} />
            </Link>
          </span>
        }
      >
        See when ChatGPT, Claude, Perplexity and others read {site.domain}, and which pages.
      </SettingsIntro>

      <SettingsGroup title="Report crawler visits" hint={<span className="flex items-center gap-2">Crawlers never run the script, so your server tells LogBeam <LogoStack label="Known AI crawlers" marks={CRAWLER_MARKS} /></span>}>
        <SettingsRow
          icon={<RowTile><TerminalIcon width={16} height={16} /></RowTile>}
          title="Let your coding agent do it"
          hint="It adds a small reporter to your server. LogBeam keeps only known AI crawlers."
          control={
            <>
              <span className="hidden md:flex">
                <AgentStack />
              </span>
              <CopyPrompt text={setup.prompt} />
            </>
          }
        />
        <DisclosureRow icon={<RowTile><CodeIcon width={16} height={16} /></RowTile>} title="Add it by hand" hint="One POST with the requests your server served" label="Show example">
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
          <p className="text-xs leading-relaxed text-muted">
            Send up to 500 requests per call. LogBeam keeps only the ones from known AI crawlers and drops the query string. Add <code className="text-ink">ts</code> (ISO time) when you report requests later than they happened; retries of the same request are counted once.
          </p>
        </DisclosureRow>
      </SettingsGroup>

      <SettingsGroup title="Server key" hint="Keep it on your server, never in the browser">
        {canEdit ? (
          <CrawlerKeyRow siteId={site.id} existing={crawlerKey} canEdit={canEdit} />
        ) : (
          <SettingsRow icon={<RowTile><KeyIcon width={16} height={16} /></RowTile>} title="Crawler key" hint="Owners, admins and members manage the crawler key." />
        )}
      </SettingsGroup>
    </div>
  );
}
