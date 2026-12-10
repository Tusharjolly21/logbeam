import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { countryName, dimensionLabel } from "@/lib/dashboard/labels";
import type { Panel, PanelTab } from "@/lib/dashboard/panels";
import type { Dimension, Row } from "@/lib/stats";
import { filterFor, filterPatch } from "@/lib/stats/filters";
import { rowChanges } from "@/lib/stats/compare";
import { dimensionUrl, isPageDimension } from "@/lib/dashboard/page-url";
import type { Tone } from "@/lib/dashboard/marks";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import type { ReactNode } from "react";
import { BarList } from "./bar-list";
import { Card } from "./card";
import { dimensionMark } from "./dimension-mark";
import { ArrowRightIcon, CoinIcon, EyeIcon, FileIcon, GlobeIcon, LinkIcon, MonitorIcon } from "./icons";
import { CARD_LIMIT, DETAILS_PARAM } from "@/lib/dashboard/details";
import Link from "next/link";
import { WorldMap } from "./world-map";
import type { LandingMoney } from "@/lib/revenue/landing";
import { formatMoney } from "@/lib/format";

export const PANEL_TONE: Record<Panel["id"], Tone> = {
  pages: "blue",
  sources: "red",
  devices: "purple",
  countries: "teal",
};

export const PANEL_ICON: Record<Panel["id"], ReactNode> = {
  pages: <FileIcon />,
  sources: <LinkIcon />,
  devices: <MonitorIcon />,
  countries: <GlobeIcon />,
};

/** One overview panel (Sources, Devices...) showing the rows of its selected tab. */
export function BreakdownCard({
  panel,
  tab,
  rows: allRows,
  params,
  basePath,
  totalVisitors,
  filterable = false,
  viewAll = false,
  siteDomain,
  previousRows,
  share,
  pageReportHref,
  landingMoney,
}: {
  panel: Panel;
  tab: PanelTab;
  rows: Row[];
  params: SearchParams;
  basePath: string;
  /** The period's unique visitors (the KPI): hovering a row shows its share of them. */
  totalVisitors?: number;
  /** Each row links to the same page filtered by it. */
  filterable?: boolean;
  /**
   * Offer "View all" (the `?details=` drawer). The card shows CARD_LIMIT rows; pass one more than
   * that, and the link appears only when that extra row shows there is more to see.
   */
  viewAll?: boolean;
  /** The site's domain: page rows get a small icon that opens the live page there. */
  siteDomain?: string;
  /** While comparing with the previous period: its rows, so each row shows whether it went up, down or is new. */
  previousRows?: Row[];
  /** The share button for this card (components/share), shown at its top right. */
  share?: ReactNode;
  /** Page rows (Top, Entry and Exit pages) open that page's own report here instead of filtering by it. */
  pageReportHref?: (path: string) => string;
  /**
   * Revenue per landing page, when the site sold something in the period: the Entry pages tab then shows each
   * page's revenue and the share of its landing visitors who bought, in place of the view count.
   */
  landingMoney?: { currency: string; byPage: ReadonlyMap<string, LandingMoney> };
}) {
  // Judged on the rows as fetched (CARD_LIMIT + 1), so hiding the "" row never hides View all.
  const more = viewAll && allRows.length > CARD_LIMIT;
  const shown = tab.hideEmpty ? allRows.filter((r) => r.key !== "") : allRows;
  const rows = viewAll ? shown.slice(0, CARD_LIMIT) : shown;
  const tabs = panel.tabs.map((t) => ({
    label: t.label,
    // The first tab is the default, so it gets the shorter URL.
    href: hrefWith(basePath, params, {
      [panel.id]: t === panel.tabs[0] ? null : t.dimension,
    }),
    active: t === tab,
  }));
  const icons = remoteIconsEnabled();
  const changes = previousRows ? rowChanges(rows, previousRows) : null;
  const filterHref = (key: string) => hrefWith(basePath, params, filterPatch(filterFor(tab.dimension, key)));
  const rowHref = rowLink(tab.dimension, filterable ? filterHref : undefined, pageReportHref);
  const money = tab.dimension === "entry_page" ? landingMoney : undefined;
  return (
    <Card title={panel.title} tabs={tabs} icon={PANEL_ICON[panel.id]} tone={PANEL_TONE[panel.id]} action={share}>
      {tab.dimension === "country" && rows.length > 0 && (
        <WorldMap
          className="mt-4"
          values={rows.map((r) => ({ country: r.key, value: r.visitors }))}
          tone={PANEL_TONE[panel.id]}
          label={mapLabel(rows)}
          href={filterable ? filterHref : undefined}
          legend
        />
      )}
      <BarList
        rows={rows.map((r) => ({
          key: r.key,
          visitors: r.visitors,
          count: r.pageviews,
          rate: money ? (money.byPage.get(r.key)?.rate ?? null) : undefined,
        }))}
        keyLabel={tab.keyLabel}
        emptyLabel={tab.emptyLabel}
        label={(key) => dimensionLabel(tab.dimension, key)}
        shareOf={totalVisitors}
        tone={PANEL_TONE[panel.id]}
        countIcon={money ? <CoinIcon /> : <EyeIcon />}
        countLabel={money ? "Revenue" : undefined}
        countText={money ? (r) => <MoneyText cents={money.byPage.get(r.key)?.revenueCents ?? 0} currency={money.currency} /> : undefined}
        rateLabel={money ? "Bought" : undefined}
        href={rowHref}
        opensPage={opensPageReport(tab.dimension, pageReportHref)}
        external={siteDomain ? (key) => dimensionUrl(tab.dimension, key, siteDomain) : undefined}
        mark={(key) => dimensionMark(tab.dimension, key, { remote: icons })}
        change={changes ? (key) => changes.get(key) : undefined}
      />
      {more && (
        <div className="mt-3 flex justify-end">
          <Link href={hrefWith(basePath, params, { [DETAILS_PARAM]: tab.dimension })} scroll={false} className="btn btn-sm gap-1.5 text-muted">
            View all
            <ArrowRightIcon />
          </Link>
        </div>
      )}
    </Card>
  );
}

/**
 * Where a report row leads: a page row to its page report when there is one (a recorded path, never the
 * unknown "" row), anything else to the filter.
 */
export function rowLink(dimension: Dimension, filterHref: ((key: string) => string) | undefined, pageReportHref: ((path: string) => string) | undefined): ((key: string) => string) | undefined {
  if (!pageReportHref || !isPageDimension(dimension)) return filterHref;
  return (key) => (key.startsWith("/") ? pageReportHref(key) : (filterHref?.(key) ?? pageReportHref(key)));
}

/** A landing page's revenue: pages that made money in full ink, the rest quiet so those stand out. */
function MoneyText({ cents, currency }: { cents: number; currency: string }) {
  return <span className={cents === 0 ? "" : "font-medium text-ink"}>{formatMoney(cents, currency)}</span>;
}

/** Which rows open a page report (see rowLink), so their link starts at the top of that page. */
export function opensPageReport(dimension: Dimension, pageReportHref: ((path: string) => string) | undefined): ((key: string) => boolean) | undefined {
  return pageReportHref && isPageDimension(dimension) ? (key) => key.startsWith("/") : undefined;
}

/** What the countries map shows, in words, for screen readers. */
export function mapLabel(rows: readonly Row[]): string {
  const top = rows
    .filter((r) => r.key && r.visitors > 0)
    .slice(0, 3)
    .map((r) => countryName(r.key));
  if (top.length === 0) return "World map of visitors by country";
  const list = top.length > 1 ? `${top.slice(0, -1).join(", ")} and ${top.at(-1)}` : top[0];
  return `World map of visitors by country. Most visitors from ${list}.`;
}
