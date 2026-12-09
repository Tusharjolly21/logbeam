import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { ArrowRightIcon, EnterIcon, FileIcon, RouteIcon } from "@/components/icons";
import { JourneyExplorer, type ExplorerColumnView } from "@/components/journey-explorer";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/segmented";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount, formatRate } from "@/lib/format";
import { formatExplorePath, loadJourneys, parseAnchor, parseExplorePath, parsePathLength, PATH_LENGTHS, type JourneysReport } from "@/lib/journeys/explore";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "Journeys · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Journeys: the paths sessions take through the site. The explorer opens a column of next pages for
 * each page picked (`?path=` holds the picks as JSON, `?start=any` starts from any page instead of the
 * entry page), and the list below ranks the most common paths from the entry page (`?steps=`).
 */
export default async function JourneysPage({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Search }) {
  const { siteId } = await params;
  const { site } = await getSiteForPage(siteId);
  const query = firstValues(await searchParams);
  const range = resolveRange(query, new Date(), site.timezone);
  const basePath = `/dashboard/${site.id}/journeys`;
  const path = parseExplorePath(query.path);
  const anchor = parseAnchor(query.start);
  const length = parsePathLength(query.steps);

  let report: JourneysReport | null = null;
  let error: string | null = null;
  try {
    report = await loadJourneys(getStatsSource(), site.id, range, { path, anchor, length });
  } catch (e) {
    console.error("journeys query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load journeys. Check the server logs.";
  }

  const href = (patch: Record<string, string | null>) => hrefWith(basePath, query, patch);
  const columns: ExplorerColumnView[] = (report?.columns ?? []).map((col, i) => ({
    id: `${i}:${col.prefix.join("\n")}`,
    title: i === 0 ? (anchor === "entry" ? "Entry page" : "Any page") : `Step ${i + 1}`,
    total: col.total,
    exits: col.exits,
    others: col.others,
    // Picking a page follows it; picking the picked page again closes the steps after it.
    rows: col.rows.map((r) => ({ ...r, href: href({ path: formatExplorePath(r.selected ? col.prefix : [...col.prefix, r.key]) }) })),
  }));

  return (
    <>
      <PageHeader title="Journeys" actions={<RangeMenu range={range} basePath={basePath} params={query} />} />
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <Card
            title="Explore journeys"
            icon={<RouteIcon />}
            tone="blue"
            hint="Pick a page to see where sessions went next, step by step. A reload of the same page counts once."
          >
            <div className="mb-4 mt-3 flex flex-wrap items-center justify-between gap-3">
              <Segmented
                label="Start from"
                value={anchor}
                items={[
                  { key: "entry", label: "Entry page", icon: <EnterIcon />, href: href({ start: null, path: null }) },
                  { key: "any", label: "Any page", icon: <FileIcon />, href: href({ start: "any", path: null }) },
                ]}
              />
              {path.length > 0 && (
                <Link href={href({ path: null })} scroll={false} className="text-sm text-muted transition-colors hover:text-ink">
                  Start over
                </Link>
              )}
            </div>
            {columns.length === 0 ? (
              <EmptyState icon={<RouteIcon />} title="No page views in this period">
                Journeys appear once sessions view pages. Try a longer date range.
              </EmptyState>
            ) : (
              <JourneyExplorer columns={columns} />
            )}
          </Card>

          <Card title="Top journeys" icon={<RouteIcon />} tone="purple" hint={`The most common paths from the entry page, cut to the first ${length} pages. Out of the ${formatCount(report.top.total)} sessions that viewed more than one page.`}>
            <div className="mb-3 mt-3">
              <Segmented label="Pages per journey" value={String(length)} scroll={false} items={PATH_LENGTHS.map((n) => ({ key: String(n), label: `${n} pages`, href: href({ steps: String(n) }) }))} />
            </div>
            {report.top.rows.length === 0 ? (
              <EmptyState icon={<RouteIcon />} title="No journeys in this period">
                Try a longer date range.
              </EmptyState>
            ) : (
              <ol className="divide-y divide-line">
                {report.top.rows.map((r, i) => {
                  const share = report.top.total ? r.sessions / report.top.total : 0;
                  return (
                    <li key={r.path.join("\n")}>
                      <Link
                        href={href({ start: null, path: formatExplorePath(r.path) })}
                        scroll={false}
                        title="Open this journey in the explorer"
                        className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-surface-2/70"
                      >
                        <span className="tabular w-5 shrink-0 text-right text-xs text-muted">{i + 1}</span>
                        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                          {r.path.map((p, j) => (
                            <span key={j} className="flex min-w-0 items-center gap-1.5">
                              {j > 0 && <ArrowRightIcon width={12} height={12} className="shrink-0 text-muted" aria-hidden />}
                              <span className="chip max-w-[16rem] truncate font-mono text-[0.78rem]">{p}</span>
                            </span>
                          ))}
                        </span>
                        <span className="tabular w-16 shrink-0 text-right text-sm font-medium">{formatCount(r.sessions)}</span>
                        <span className="tabular w-14 shrink-0 text-right text-xs text-muted">{formatRate(share)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
