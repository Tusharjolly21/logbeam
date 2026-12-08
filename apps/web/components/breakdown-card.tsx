import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { dimensionLabel } from "@/lib/dashboard/labels";
import type { Panel, PanelTab } from "@/lib/dashboard/panels";
import type { Row } from "@/lib/stats";
import { filterFor, filterParam, filterValueParam } from "@/lib/stats/filters";
import type { Tone } from "@/lib/dashboard/marks";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import type { ReactNode } from "react";
import { BarList } from "./bar-list";
import { Card } from "./card";
import { dimensionMark } from "./dimension-mark";
import { EyeIcon, FileIcon, GlobeIcon, LinkIcon, MonitorIcon } from "./icons";

const PANEL_TONE: Record<Panel["id"], Tone> = {
  pages: "blue",
  sources: "red",
  devices: "purple",
  countries: "teal",
};

const PANEL_ICON: Record<Panel["id"], ReactNode> = {
  pages: <FileIcon />,
  sources: <LinkIcon />,
  devices: <MonitorIcon />,
  countries: <GlobeIcon />,
};

/** One overview panel (Sources, Devices...) showing the rows of its selected tab. */
export function BreakdownCard({
  panel,
  tab,
  rows,
  params,
  basePath,
  filterable = false,
}: {
  panel: Panel;
  tab: PanelTab;
  rows: Row[];
  params: SearchParams;
  basePath: string;
  /** Each row links to the same page filtered by it. */
  filterable?: boolean;
}) {
  const tabs = panel.tabs.map((t) => ({
    label: t.label,
    // The first tab is the default, so it gets the shorter URL.
    href: hrefWith(basePath, params, {
      [panel.id]: t === panel.tabs[0] ? null : t.dimension,
    }),
    active: t === tab,
  }));
  const icons = remoteIconsEnabled();
  const filterHref = (key: string) => {
    const f = filterFor(tab.dimension, key);
    return hrefWith(basePath, params, { [filterParam(f.dimension)]: filterValueParam(f.value) });
  };
  return (
    <Card title={panel.title} tabs={tabs} icon={PANEL_ICON[panel.id]} tone={PANEL_TONE[panel.id]}>
      <BarList
        rows={rows.map((r) => ({
          key: r.key,
          visitors: r.visitors,
          count: r.pageviews,
        }))}
        keyLabel={tab.keyLabel}
        emptyLabel={tab.emptyLabel}
        label={(key) => dimensionLabel(tab.dimension, key)}
        tone={PANEL_TONE[panel.id]}
        countIcon={<EyeIcon />}
        href={filterable ? filterHref : undefined}
        mark={(key) => dimensionMark(tab.dimension, key, { remote: icons })}
      />
    </Card>
  );
}
