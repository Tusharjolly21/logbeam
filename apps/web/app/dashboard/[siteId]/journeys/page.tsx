import { ActiveFilters } from "@/components/active-filters";
import { Card, EmptyState, ErrorPanel } from "@/components/card";
import { ArrowRightIcon, EnterIcon, FileIcon, RouteIcon } from "@/components/icons";
import { JourneyExplorer, PageName, type ExplorerColumnView } from "@/components/journey-explorer";
import { RangeMenu } from "@/components/range-menu";
import { PageHeader } from "@/components/shell/page-header";
import { Segmented } from "@/components/segmented";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount, formatRate } from "@/lib/format";
import { formatExplorePath, loadJourneys, parseAnchor, parseExplorePath, parsePathLength, PATH_LENGTHS, type JourneysReport } from "@/lib/journeys/explore";
import { resolveRange } from "@/lib/range";
import { getSiteForPage } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";
import { pageReportHref } from "@/lib/pages/href";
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
    title: i === 0 ? (anchor === "entry" ? "Landed on" : "Viewed") : "Then went to",
    total: col.total,
    exits: col.exits,
    others: col.others,
    // Picking a page follows it; picking the picked page again closes the steps after it.
    rows: col.rows.map((r) => ({ ...r, href: href({ path: formatExplorePath(r.selected ? col.prefix : [...col.prefix, r.key]) }), report: pageReportHref(site.id, r.key, query, "journeys") })),
  }));

  return (
    <>
      <PageHeader title="Journeys" actions={<RangeMenu range={range} basePath={basePath} params={query} />}>
        How people move through {site.domain}: the page they land on, where they click next, and where they leave.
      </PageHeader>
      <ActiveFilters
        label="Following"
        items={
          path.length > 0
            ? [
                {
                  key: "path",
                  name: anchor === "entry" ? "Landed on" : "Viewed",
                  op: <></>,
                  value: (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {path.map((p, i) => (
                        <span key={i} className="inline-flex min-w-0 items-center gap-1.5">
                          {i > 0 && <ArrowRightIcon aria-hidden width={12} height={12} className="shrink-0 text-muted" />}
                          <span className="truncate">
                            <PageName path={p} />
                          </span>
                        </span>
                      ))}
                    </span>
                  ),
                  removeHref: href({ path: null }),
                  removeLabel: "Stop following this path",
                },
              ]
            : []
        }
        clearHref={href({ path: null })}
        clearLabel="Start over"
      />
      {error || !report ? (
        <ErrorPanel>{error}</ErrorPanel>
      ) : (
        <div className="space-y-5">
          <Card title="Follow a journey" icon={<RouteIcon />} hint="Pick a page, then keep picking, to follow where people went step by step. A reload of the same page counts once.">
            <div className="mb-4 mt-3 flex flex-wrap items-center justify-between gap-3">
              <Segmented
                label="Start from"
                value={anchor}
                items={[
                  { key: "entry", label: "Start where they landed", icon: <EnterIcon />, href: href({ start: null, path: null }) },
                  { key: "any", label: "Start from any page", icon: <FileIcon />, href: href({ start: "any", path: null }) },
                ]}
              />
            </div>
            {columns.length === 0 ? (
              <EmptyState icon={<RouteIcon />} title="No page views in this period">
                Journeys appear once sessions view pages. Try a longer date range.
              </EmptyState>
            ) : (
              <JourneyExplorer columns={columns} />
            )}
          </Card>

          <Card title="Most common paths" icon={<RouteIcon />} hint={`The routes people take most often from the page they landed on, out of ${formatCount(report.top.total)} visits that viewed more than one page.`}>
            <div className="mb-3 mt-3 flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted">Show the first</span>
              <Segmented label="Pages per path" value={String(length)} scroll={false} items={PATH_LENGTHS.map((n) => ({ key: String(n), label: `${n} pages`, href: href({ steps: String(n) }) }))} />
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
                        title="Follow this path above"
                        className="group -mx-2 flex items-center gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2/70"
                      >
                        <span className="tabular w-5 shrink-0 text-right text-sm text-muted">{i + 1}</span>
                        <PathFlow path={r.path} />
                        <span className="flex shrink-0 flex-col items-end leading-tight">
                          <span className="tabular text-sm font-medium">{formatCount(r.sessions)} visits</span>
                          <span className="tabular text-xs text-muted">{formatRate(share)}</span>
                        </span>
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

/** One path as steps in order: each page on a quiet chip, arrows between, names in normal type that wrap. */
function PathFlow({ path }: { path: readonly string[] }) {
  return (
    <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-y-2">
      {path.map((p, j) => (
        <li key={j} className="flex min-w-0 items-center">
          {j > 0 && <ArrowRightIcon aria-hidden width={14} height={14} className="mx-2 shrink-0 text-muted" />}
          <span className="flex min-w-0 items-center gap-2 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 ring-1 ring-line">
            <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${j === 0 ? "bg-accent" : "bg-[var(--text-secondary)] opacity-60"}`} />
            <span className="min-w-0 text-sm">
              <PageName path={p} />
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
