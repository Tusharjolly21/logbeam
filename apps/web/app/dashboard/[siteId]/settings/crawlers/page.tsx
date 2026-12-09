import Link from "next/link";
import { CodeBlock } from "@/components/code-block";
import { BotIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { getCurrentWorkspace } from "@/lib/auth";
import { crawlerKeys } from "@/lib/crawler-keys";
import { crawlerUrl as crawlerEndpoint } from "@/lib/sites-core";
import { getSiteForPage } from "@/lib/sites";
import { CrawlerKeyForm } from "../crawler-key-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI crawler settings · LogBeam" };

/** AI crawlers: the server key and the request format for reporting crawler visits. */
export default async function CrawlerSettingsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const workspace = await getCurrentWorkspace();
  const canEdit = workspace.role !== "viewer";
  const crawlerStatus = await crawlerKeys().status(workspace.id, site.id);
  const crawlerKey = crawlerStatus.ok && crawlerStatus.value ? { prefix: crawlerStatus.value.prefix, createdAt: crawlerStatus.value.createdAt.toISOString() } : null;
  const crawlerUrl = crawlerEndpoint();

  const section = "card p-5 sm:p-6";
  return (
    <>
      <section className={section}>
        <SectionTitle icon={<BotIcon />}>AI crawlers</SectionTitle>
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

      <p className="px-1 text-xs leading-relaxed text-muted">
        See what they read on the <Link href={`/dashboard/${site.id}/crawlers`} className="font-medium text-ink hover:underline">AI crawlers</Link> report.
      </p>
    </>
  );
}
