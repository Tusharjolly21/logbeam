import Link from "next/link";
import { AiPath } from "@/components/ai-search/ai-path";
import { AiPagesTable, PageList, ProviderList } from "@/components/ai-search/sections";
import { Card, EmptyState, ErrorPanel, Notice } from "@/components/card";
import { ArrowUpIcon, AssistantIcon, BotIcon, CursorIcon, EyeIcon, FileIcon, LayersIcon } from "@/components/icons";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { loadAiSearch } from "@/lib/ai-search/load";
import type { AiSearchReport } from "@/lib/ai-search/report";
import { getCrawlerStats } from "@/lib/crawlers";
import { firstValues } from "@/lib/dashboard/href";
import { formatCount, percentChange } from "@/lib/format";
import { previousRange, resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { SetupSteps } from "@/components/install/setup-steps";
import { readCrawlerSetup } from "@/lib/crawlers/setup";
import { crawlersSetup } from "@/lib/install/setup-props";
import { getStatsSource } from "@/lib/stats";
import { GoogleAiCard } from "@/components/search-console/google-ai-card";
import { keptQuery } from "@/components/shell/nav";
import { googleAiStateFor } from "@/lib/search-console/read";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI search · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** How many pages the table shows: the busiest, by AI visits then reads. */
const TABLE_ROWS = 50;

/** "23 visits per 100 live reads". */
function perHundred(rate: number | null): string | null {
  if (rate === null) return null;
  const n = rate * 100;
  return `${n >= 10 ? Math.round(n) : n.toFixed(1)} visits per 100 live reads`;
}

export default async function AiSearchPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site, role } = await getSiteForPage(siteId);
  const crawlers = crawlersSetup(site);
  const query = firstValues(await searchParams);
  const now = new Date();
  const range = resolveRange(query, now, site.timezone);
  const basePath = `/dashboard/${site.id}`;
  const here = `${basePath}/ai-search`;

  const googleAi = googleAiStateFor(site.id, range, previousRange(range, now));
  let report: AiSearchReport | null = null;
  let error: string | null = null;
  try {
    let crawlers = null;
    try {
      crawlers = getCrawlerStats();
    } catch {
      // No crawler store: the report shows the visits side only.
    }
    report = await loadAiSearch(getStatsSource(), crawlers, site.id, range, previousRange(range, now), (e) => console.error("AI search crawler query failed", e));
  } catch (e) {
    console.error("AI search query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load the AI search report. Check the server logs.";
  }

  const t = report?.totals;
  const nothing = report !== null && t !== undefined && t.crawled + t.live + t.visits + t.previousCrawled + t.previousLive + t.previousVisits === 0;
  // No crawler data in either period: is the server set up to report crawlers (quiet), waiting for its first report,
  // or not set up at all? Only "not set up" shows zeros as "not tracked" and asks to set it up.
  const setup = report && !report.crawlerTracking ? await readCrawlerSetup(site) : null;
  const crawls = setup === null || setup.kind !== "off";
  const googleState = await googleAi;
  const google = googleState && <GoogleAiCard state={googleState} searchHref={`${basePath}/search${keptQuery({ get: (k) => query[k] ?? null })}`} settingsHref={`${basePath}/settings/search-console`} canEdit={role !== "viewer"} />;

  return (
    <>
      <PageHeader title="AI search" actions={<RangeMenu range={range} basePath={here} params={query} />}>
        How AI assistants like ChatGPT, Claude and Perplexity read your site and send people to it.
      </PageHeader>
      {error || !report || !t ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : nothing && setup && setup.kind !== "off" ? (
        <div className="space-y-5">
        <div className="card">
          <EmptyState
            icon={<AssistantIcon />}
            title={setup.kind === "receiving" ? "Nothing from AI in this period" : "Nothing from AI yet"}
            action={
              setup.kind === "waiting" ? (
                <Link href={crawlers.settingsPath ?? ""} className="btn btn-sm">
                  Open crawler settings
                </Link>
              ) : undefined
            }
          >
            {setup.kind === "receiving"
              ? `No AI crawler read your pages and no visitor came from an AI answer. Your server last reported a crawler on ${setup.lastDay}. Try a longer date range.`
              : `Your crawler key is ready (made ${setup.keyDay}), but your server has not reported a crawler yet, and no visitor came from an AI answer in this period.`}
          </EmptyState>
        </div>
        {google}
        </div>
      ) : nothing ? (
        <div className="space-y-5">
        <div className="card">
          <SetupSteps
            icon={<AssistantIcon />}
            title="Nothing from AI yet"
            prompt={crawlers.prompt}
            moreHref={crawlers.everythingHref}
            promptHint="AI crawlers skip the tracking script, so it reports them from your server, in the background."
            finish={{ title: "Create a crawler key", hint: "Your server sends it with each report.", href: crawlers.settingsPath ?? "", label: "Open settings" }}
          >
            See what ChatGPT, Claude and Perplexity read on your site, next to the visitors their answers send you. Those visits show up by themselves.
          </SetupSteps>
        </div>
        {google}
        </div>
      ) : (
        <div className="space-y-5">
          <section className="card relative overflow-hidden p-5">
            <span aria-hidden className="anim-beam pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--accent)_8%,transparent),transparent)]" />
            <div className="relative">
              <h2 className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
                <span className="flex size-7 items-center justify-center rounded-[9px] border border-accent/20 bg-accent/10 text-accent">
                  <AssistantIcon width={15} height={15} />
                </span>
                How AI finds {site.domain}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {t.pagesRead > 0 ? `AI read ${formatCount(t.pagesRead)} ${t.pagesRead === 1 ? "page" : "pages"} and sent visitors to ${formatCount(t.pagesCited)}.` : `AI assistants sent visitors to ${formatCount(t.pagesCited)} ${t.pagesCited === 1 ? "page" : "pages"}.`}{" "}
                Compared with the previous period.
              </p>
              <div className="mt-4">
                <AiPath
                  steps={[
                    {
                      key: "crawled",
                      label: "Crawled",
                      caption: "Training, indexing and general crawlers copied your pages for later.",
                      icon: <BotIcon />,
                      tone: "purple",
                      value: crawls ? t.crawled : null,
                      change: report.crawlerTracking ? percentChange(t.crawled, t.previousCrawled) : null,
                    },
                    {
                      key: "live",
                      label: "Read live",
                      caption: "An assistant opened a page while answering someone's question.",
                      icon: <EyeIcon />,
                      tone: "teal",
                      value: crawls ? t.live : null,
                      change: report.crawlerTracking ? percentChange(t.live, t.previousLive) : null,
                    },
                    {
                      key: "visits",
                      label: "Visited",
                      caption: "People clicked a link in an AI answer and landed on your site.",
                      icon: <CursorIcon />,
                      tone: "accent",
                      value: t.visits,
                      change: percentChange(t.visits, t.previousVisits),
                    },
                  ]}
                  links={[null, crawls ? perHundred(t.clickThrough) : null]}
                />
              </div>
            </div>
          </section>

          {google}

          {setup?.kind === "waiting" && (
            <Notice title="Waiting for your server's first crawler report.">
              Your crawler key was made on {setup.keyDay}. Once your server reports a request from GPTBot, ClaudeBot or another AI crawler, the first two steps fill in.{" "}
              <Link href={`${basePath}/settings/crawlers`} className="font-medium text-accent hover:underline">
                Open crawler settings
              </Link>
            </Notice>
          )}
          {setup?.kind === "off" && (
            <Notice title="Only half the picture.">
              You see the visitors AI sends, but not which pages AI reads: crawlers like GPTBot and ClaudeBot never run the tracking script.{" "}
              <Link href={`${basePath}/settings/crawlers`} className="font-medium text-accent hover:underline">
                Send crawler requests from your server
              </Link>{" "}
              to fill in the first two steps.
            </Notice>
          )}

          <Card title="By AI company" icon={<LayersIcon />} tone="purple" hint="What each company's crawlers read, against the visitors its assistants sent.">
            <ProviderList rows={report.providers} crawls={crawls} />
          </Card>

          <div className="grid gap-5 md:grid-cols-2 [&>*]:min-w-0">
            <Card title="Rising in AI answers" icon={<ArrowUpIcon />} tone="green" hint="Pages AI sends more visitors to than in the previous period.">
              <PageList rows={report.rising} figure={(r) => <span className="text-good">+{formatCount(r.visits - r.previousVisits)}</span>} empty="No page gained AI visitors in this period." />
            </Card>
            <Card title="Read a lot, rarely linked" icon={<EyeIcon />} tone="orange" hint="Pages assistants read live while answering, with far fewer visits than your other pages get for the same reads. A clear title, a summary at the top and a reason to click help.">
              <PageList
                rows={report.unlinked}
                figure={(r) => (
                  <span className="text-muted">
                    {formatCount(r.live)} reads · {formatCount(r.visits)} {r.visits === 1 ? "visit" : "visits"}
                  </span>
                )}
                empty={!crawls ? "Needs crawler tracking." : report.crawlerTracking ? "Every page AI reads live sends visitors at about your usual rate." : "No live reads in this period."}
              />
            </Card>
          </div>

          <Card
            title="Pages"
            icon={<FileIcon />}
            tone="blue"
            hint={`Every page AI read or linked to, most AI visits first.${report.pages.length > TABLE_ROWS ? ` Showing the top ${TABLE_ROWS}.` : ""}`}
          >
            <AiPagesTable rows={report.pages.slice(0, TABLE_ROWS)} crawls={crawls} />
          </Card>
        </div>
      )}
    </>
  );
}
