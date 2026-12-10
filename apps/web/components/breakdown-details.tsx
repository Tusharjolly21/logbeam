import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { DETAILS_LIMIT, DETAILS_PARAM, withShares } from "@/lib/dashboard/details";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { dimensionUrl } from "@/lib/dashboard/page-url";
import type { Panel, PanelTab } from "@/lib/dashboard/panels";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { formatCount } from "@/lib/format";
import { filterFor, filterParam, filterValueParam } from "@/lib/stats/filters";
import type { Row } from "@/lib/stats/types";
import { opensPageReport, PANEL_ICON, PANEL_TONE, rowLink } from "./breakdown-card";
import { DetailsTable } from "./details-table";
import { dimensionMark } from "./dimension-mark";
import { Drawer } from "./drawer";
import { SectionTitle } from "./section-title";

/**
 * "View all" for one report card: every row of the selected tab (up to DETAILS_LIMIT), each with its
 * share of the period's visitors, searchable. Opened and closed by `?details=`, so it can be shared.
 */
export function BreakdownDetails({
  panel,
  tab,
  rows,
  totalVisitors,
  params,
  basePath,
  siteDomain,
  pageReportHref,
}: {
  panel: Panel;
  tab: PanelTab;
  rows: Row[];
  totalVisitors: number;
  params: SearchParams;
  basePath: string;
  /** The site's domain: page rows get a small icon that opens the live page there. */
  siteDomain?: string;
  /** Page rows open that page's own report instead of filtering by it. */
  pageReportHref?: (path: string) => string;
}) {
  const icons = remoteIconsEnabled();
  const closed = { ...params, [DETAILS_PARAM]: undefined };
  const title = panel.tabs.length > 1 ? `${panel.title} · ${tab.label}` : panel.title;
  const filterHref = (key: string) => {
    const f = filterFor(tab.dimension, key);
    return hrefWith(basePath, closed, { [filterParam(f.dimension)]: filterValueParam(f.value) });
  };
  const href = rowLink(tab.dimension, filterHref, pageReportHref)!;
  const opens = opensPageReport(tab.dimension, pageReportHref);
  const table = withShares(rows, totalVisitors).map((r) => {
    return {
      key: r.key,
      label: dimensionLabel(tab.dimension, r.key),
      href: href(r.key),
      opensPage: opens?.(r.key) ?? false,
      external: siteDomain ? dimensionUrl(tab.dimension, r.key, siteDomain) : null,
      mark: dimensionMark(tab.dimension, r.key, { remote: icons }),
      visitors: r.visitors,
      pageviews: r.pageviews,
      percent: r.percent,
    };
  });
  return (
    <Drawer
      label={title}
      closeHref={hrefWith(basePath, closed, {})}
      header={
        <div>
          <SectionTitle icon={PANEL_ICON[panel.id]} tone={PANEL_TONE[panel.id]}>
            {title}
          </SectionTitle>
          <p className="mt-1 text-xs text-muted">
            {rows.length >= DETAILS_LIMIT ? `The top ${formatCount(DETAILS_LIMIT)}` : `${formatCount(rows.length)} ${rows.length === 1 ? "row" : "rows"}`}, ranked by visitors. % is the share of all {formatCount(totalVisitors)} visitors.
          </p>
        </div>
      }
    >
      <DetailsTable rows={table} keyLabel={tab.keyLabel} emptyLabel={tab.emptyLabel} tone={PANEL_TONE[panel.id]} />
    </Drawer>
  );
}
