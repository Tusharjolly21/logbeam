import { dimensionLabel } from "@/lib/dashboard/labels";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import { formatCount, formatMoney } from "@/lib/format";
import { BUYER_AS_DIMENSION, BUYER_KEY_LABEL, BUYER_TITLE, drilldownDimensions } from "@/lib/revenue/drilldown";
import { BUYER_DIMENSIONS, type AttributionBy, type AttributionDetail } from "@/lib/revenue/types";
import { AttributionTable } from "./attribution-table";
import { dimensionMark } from "./dimension-mark";
import { Drawer } from "./drawer";
import type { ReactNode } from "react";
import { CoinIcon, FileIcon, GlobeIcon, LayersIcon, LinkIcon, MonitorIcon, SidebarIcon } from "./icons";
import { SectionTitle } from "./section-title";

const BUYER_ICON: Record<(typeof BUYER_DIMENSIONS)[number], ReactNode> = {
  source: <LinkIcon />,
  landing: <FileIcon />,
  country: <GlobeIcon />,
  device: <MonitorIcon />,
  browser: <SidebarIcon />,
  os: <LayersIcon />,
};

/** "" in a buyer breakdown: no first page view, or one without this value. */
const BUYER_UNKNOWN = { source: "Direct or unknown", landing: "Unknown", country: "Unknown", device: "Unknown", browser: "Unknown", os: "Unknown" } as const;

/**
 * One attribution row in the drawer (`?row=`): who the buyers behind it were, read from the same
 * first page view the revenue was attributed to.
 */
export function AttributionDrawer({
  title,
  byLabel,
  by,
  detail,
  currency,
  closeHref,
}: {
  /** The row's display text. */
  title: string;
  /** What the row is, e.g. "Source". */
  byLabel: string;
  by: AttributionBy;
  detail: AttributionDetail;
  currency: string;
  closeHref: string;
}) {
  const remote = remoteIconsEnabled();
  const { total } = detail;
  return (
    <Drawer
      label="Revenue drill-down"
      closeHref={closeHref}
      header={
        <>
          <p className="text-xs text-muted">{byLabel}</p>
          <SectionTitle icon={<CoinIcon />} tone="green" className="[&>span]:truncate">
            {title}
          </SectionTitle>
          <p className="text-xs text-muted">
            {formatMoney(total.revenueCents, currency)} net · {formatCount(total.purchases)} {total.purchases === 1 ? "purchase" : "purchases"} · {formatCount(total.customers)}{" "}
            {total.customers === 1 ? "customer" : "customers"}
          </p>
        </>
      }
    >
      <p className="text-xs leading-relaxed text-muted">Each buyer counts under the first page view their revenue was attributed to. Refunds count against the same line.</p>
      {drilldownDimensions(by, BUYER_DIMENSIONS).map((d) => {
        const dimension = BUYER_AS_DIMENSION[d];
        return (
          <section key={d} className="card p-4">
            <SectionTitle as="h3" size="sm" icon={BUYER_ICON[d]}>
              {BUYER_TITLE[d]}
            </SectionTitle>
            <AttributionTable
              compact
              rows={detail.breakdowns[d]}
              keyLabel={BUYER_KEY_LABEL[d]}
              unknownLabel={BUYER_UNKNOWN[d]}
              currency={currency}
              label={(k) => dimensionLabel(dimension, k)}
              mark={(k) => dimensionMark(dimension, k, { remote })}
            />
          </section>
        );
      })}
    </Drawer>
  );
}
