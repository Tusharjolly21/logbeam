import { redirect } from "next/navigation";
import { AppHeader, PageContainer } from "@/components/app-header";
import { ErrorPanel, Notice } from "@/components/card";
import { EyeIcon, GridIcon, PeopleIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { Kpi } from "@/components/kpi";
import { RangePicker } from "@/components/range-picker";
import { RefreshButton } from "@/components/refresh-button";
import { SiteSwitcher } from "@/components/site-switcher";
import { UsageBanner } from "@/components/usage-banner";
import { AllSitesToolbar } from "@/components/all-sites/toolbar";
import { SiteCardRow, SiteCardTile } from "@/components/all-sites/site-card";
import { dashboardHome } from "@/lib/all-sites/home";
import { loadSiteCards, type SiteCard } from "@/lib/all-sites/load";
import { allSitesView, parseViewOptions } from "@/lib/all-sites/view";
import { requireUser, getCurrentWorkspace } from "@/lib/auth";
import { firstValues, hrefWith } from "@/lib/dashboard/href";
import { formatCount } from "@/lib/format";
import { resolveRange } from "@/lib/range";
import { sites } from "@/lib/sites";
import { getStatsSource } from "@/lib/stats";

export const dynamic = "force-dynamic";
export const metadata = { title: "All websites · LogBeam" };

type Search = Promise<Record<string, string | string[] | undefined>>;

/** `/dashboard`: every site of the workspace on one screen, or straight to the only site. */
export default async function AllSitesPage({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const workspace = await getCurrentWorkspace();
  const list = await sites().list(workspace.id);
  const home = dashboardHome(list);
  if (home.kind === "add-site") redirect("/sites/new");
  if (home.kind === "site") redirect(`/dashboard/${home.siteId}`);

  const query = firstValues(await searchParams);
  const options = parseViewOptions(query);
  const basePath = "/dashboard";
  // The picker shows one range; each site is counted over the same choice in its own time zone.
  const pickerRange = resolveRange(query, new Date(), "UTC");
  const rangeParams = { range: query.range, from: query.from, to: query.to };

  let cards: SiteCard[] | null = null;
  let error: string | null = null;
  try {
    const refs = list.map((s) => ({ id: s.id, name: s.name, domain: s.domain, timezone: s.timezone }));
    cards = await loadSiteCards(getStatsSource(), refs, rangeParams, new Date(), (siteId, e) => console.error("all sites: query failed for", siteId, e));
  } catch (e) {
    console.error("all sites query failed", e);
    error = e instanceof Error && e.message.startsWith("No analytics store") ? e.message : "Could not load analytics data. Check the server logs.";
  }
  const view = cards ? allSitesView(cards, options) : null;
  const siteHref = (id: string) => hrefWith(`/dashboard/${id}`, rangeParams, {});

  return (
    <>
      <AppHeader email={user.email}>
        <SiteSwitcher current={null} sites={list} />
      </AppHeader>
      <PageContainer>
        <UsageBanner workspaceId={workspace.id} />
        <SectionTitle as="h1" icon={<GridIcon />} tone="accent" className="mb-4">
          All websites <span className="font-normal text-muted">· {list.length}</span>
        </SectionTitle>
        <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
          <RangePicker range={pickerRange} basePath={basePath} params={query} />
          <RefreshButton />
        </div>

        {error || !view ? (
          <ErrorPanel>{error}</ErrorPanel>
        ) : (
          <>
            <section aria-label="All websites together" className="mb-6 grid grid-cols-2 gap-3 sm:max-w-md">
              <Kpi label="Visitors" icon={<PeopleIcon />} value={formatCount(view.totals.visitors)} change={view.totals.visitorsChange} hint="Unique visitors of every site added up." />
              <Kpi label="Pageviews" icon={<EyeIcon />} value={formatCount(view.totals.pageviews)} change={view.totals.pageviewsChange} hint="Page views of every site added up." />
            </section>
            {view.totals.counted < list.length && (
              <div className="mb-4">
                <Notice tone="warning" title="Some sites could not be loaded.">
                  The totals above leave them out. Try again in a moment.
                </Notice>
              </div>
            )}

            <AllSitesToolbar basePath={basePath} params={query} options={options} />

            {view.cards.length === 0 ? (
              <p className="card p-8 text-center text-sm text-muted">No site matches “{options.q}”.</p>
            ) : options.layout === "list" ? (
              <div className="card overflow-hidden">
                <div className="hidden grid-cols-[minmax(0,1fr)_120px_6rem_6rem_4.5rem] gap-4 border-b border-line px-4 py-2 text-xs font-medium text-muted sm:grid">
                  <span>Site</span>
                  <span>Trend</span>
                  <span className="text-right">Pageviews</span>
                  <span className="text-right">Visitors</span>
                  <span className="text-right">Change</span>
                </div>
                <ul className="divide-y divide-line">
                  {view.cards.map((v) => (
                    <SiteCardRow key={v.card.site.id} view={v} href={siteHref(v.card.site.id)} />
                  ))}
                </ul>
              </div>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {view.cards.map((v) => (
                  <SiteCardTile key={v.card.site.id} view={v} href={siteHref(v.card.site.id)} />
                ))}
              </ul>
            )}
          </>
        )}
      </PageContainer>
    </>
  );
}
