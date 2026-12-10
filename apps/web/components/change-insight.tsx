import { dimensionLabel } from "@/lib/dashboard/labels";
import { hrefWith, type SearchParams } from "@/lib/dashboard/href";
import { remoteIconsEnabled } from "@/lib/icons/fetch";
import type { Driver, ExplainDimension, Explanation } from "@/lib/insights/explain";
import { beforeTracking, comparedWith, trackingSinceLabel } from "@/lib/insights/period";
import { driverLabel, headline, reason } from "@/lib/insights/text";
import type { DateRange } from "@/lib/range";
import { filterFor, filterPatch } from "@/lib/stats/filters";
import { ChangeInsightView, type InsightDriver } from "./change-insight-view";
import { dimensionMark } from "./dimension-mark";
import { FileIcon, FlagIcon } from "./icons";
import { IconTile } from "./icon-tile";

const KIND: Record<ExplainDimension, string> = { source: "Source", entry_page: "Entry page", country: "Country", device: "Device" };

/** The tile before a driver's name: a brand logo or favicon when there is one, else the dimension's own line icon. Never a letter. */
function mark(d: Driver, remote: boolean) {
  const own = dimensionMark(d.dimension, d.key, { remote });
  if (own) return own;
  return (
    <IconTile size="sm" tone={d.dimension === "country" ? "teal" : "blue"}>
      {d.dimension === "country" ? <FlagIcon /> : <FileIcon />}
    </IconTile>
  );
}

function badge(d: Driver, e: Explanation): string | null {
  if (e.direction === "up" && d.isNew && e.previous > 0) return d.dimension === "source" ? "New source" : "New";
  if (e.direction === "down" && d.gone) return "Gone quiet";
  return null;
}

/**
 * "Why did it change?" on the overview: the explanation (lib/insights) as a sentence and up to three driver
 * tiles, each a link that filters the dashboard by it. Renders nothing when neither period has visitors.
 */
export function ChangeInsight({
  explanation: e,
  previous,
  basePath,
  params,
  trackingSince,
  clockZone,
}: {
  explanation: Explanation;
  previous: DateRange;
  basePath: string;
  params: SearchParams;
  /** When the site's first visit was counted: an empty earlier period that ended before then is "not counted yet", not a rise from nothing. */
  trackingSince?: Date;
  /** The viewer's clock, for when counting started (lib/viewer-clock). */
  clockZone?: string;
}) {
  if (e.current === 0 && e.previous === 0) return null;
  if (trackingSince && beforeTracking(previous, e.previous, trackingSince)) {
    return (
      <ChangeInsightView
        direction="flat"
        headline="Nothing to compare with yet."
        reason={`LogBeam counted this site's first visit on ${trackingSinceLabel(trackingSince, clockZone ?? previous.timeZone)}, after the period this one is compared with. From the next period on, this card explains what changed and why.`}
        comparedWith={comparedWith(previous)}
        drivers={[]}
      />
    );
  }
  const remote = remoteIconsEnabled();
  // The lead source's landing page is said on its tile, so an entry page tile for the same page would repeat it.
  const shown = e.drivers.filter((d) => !(e.landing && d.dimension === "entry_page" && d.key === e.landing.key));
  const drivers: InsightDriver[] = shown.map((d) => ({
    id: `${d.dimension}:${d.key}`,
    kind: KIND[d.dimension],
    label: dimensionLabel(d.dimension, d.key) ?? (d.dimension === "source" ? "Direct / none" : "(unknown)"),
    mark: mark(d, remote),
    current: d.current,
    previous: d.previous,
    delta: d.delta,
    badge: badge(d, e),
    detail: d.dimension === "source" && e.landing ? `${e.direction === "up" ? "Landed on" : "Mostly to"} ${driverLabel("entry_page", e.landing.key)}` : null,
    href: hrefWith(basePath, params, filterPatch(filterFor(d.dimension, d.key))),
  }));
  return (
    <ChangeInsightView
      direction={e.direction}
      headline={headline(e)}
      reason={reason(e)}
      comparedWith={comparedWith(previous)}
      drivers={drivers}
    />
  );
}
