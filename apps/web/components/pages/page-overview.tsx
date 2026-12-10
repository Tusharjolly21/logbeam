"use client";

import { useState, type ReactNode } from "react";
import { bucketLabel, bucketTitle, formatCount, formatDuration, formatRate } from "@/lib/format";
import type { Interval } from "@/lib/range";
import type { Point } from "@/lib/stats/types";
import { CountUp } from "../count-up";
import { EyeIcon, LogoutIcon, PeopleIcon, TimerIcon, EnterIcon, LayersIcon } from "../icons";
import { Kpi, KpiStrip } from "../kpi";
import { LineChart } from "../line-chart";
import { ZoneFootnote } from "../zone-footnote";

type Metric = "visitors" | "pageviews";

/** A headline share of the page's visits ("Left the site here"), with its change. Null when there were none. */
export interface PageShare {
  value: number | null;
  change: number | null;
}

export interface PageFigures {
  visitors: number;
  pageviews: number;
  change: { visitors: number | null; pageviews: number | null };
  timeOnPage: { seconds: number | null; change: number | null };
  landed: PageShare;
  left: PageShare;
  /** Average depth in whole percent; null without the scroll add-on's data for this page. */
  scrolled: number | null;
}

const rate = (share: PageShare) => (share.value === null ? "–" : <CountUp value={Math.round(share.value * 10_000)} format={(n) => formatRate(n / 10_000)} />);

/**
 * Headline figures and chart of one page, in one card: visitors and views pick what the chart plots; time on
 * page, landings, exits (and scroll depth, when the add-on measures it) explain how the page does its job.
 */
export function PageOverview({
  series,
  figures,
  interval,
  timeZone,
  zoneLabel,
}: {
  series: Point[];
  figures: PageFigures;
  interval: Interval;
  timeZone: string;
  zoneLabel?: string;
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const selectable: { key: Metric; label: string; icon: ReactNode; hint: string }[] = [
    { key: "visitors", label: "Visitors", icon: <PeopleIcon />, hint: "Unique visitors who viewed this page (daily unique, like the overview)." },
    { key: "pageviews", label: "Views", icon: <EyeIcon />, hint: "Every view of this page, reloads included." },
  ];
  const f = figures;
  return (
    <section className="card overflow-hidden">
      <KpiStrip columns={f.scrolled === null ? 5 : 6}>
        {selectable.map((m) => (
          <Kpi
            key={m.key}
            label={m.label}
            icon={m.icon}
            value={<CountUp value={f[m.key]} format={formatCount} />}
            change={f.change[m.key]}
            onSelect={() => setMetric(m.key)}
            active={metric === m.key}
            hint={m.hint}
          />
        ))}
        <Kpi
          label="Time on page"
          icon={<TimerIcon />}
          hint="Typical (median) time people spent here before opening their next page. Views that ended the visit can't be timed."
          value={f.timeOnPage.seconds === null ? "–" : <CountUp value={f.timeOnPage.seconds} format={formatDuration} />}
          change={f.timeOnPage.change}
        />
        <Kpi label="Landed here" icon={<EnterIcon />} hint="How often this was the first page of the visit: people arrived on it from outside." value={rate(f.landed)} change={f.landed.change} />
        <Kpi label="Left from here" icon={<LogoutIcon />} hint="How often this was the last page of the visit: people left the site from it." value={rate(f.left)} change={f.left.change} lowerIsBetter />
        {f.scrolled !== null && (
          <Kpi label="Scrolled" icon={<LayersIcon />} hint="Average depth people scrolled to on this page, from the scroll add-on." value={`${f.scrolled}%`} change={null} />
        )}
      </KpiStrip>
      <div className="px-4 pt-4 sm:px-5">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
          <span aria-hidden className="size-2 rounded-full bg-accent" />
          {selectable.find((m) => m.key === metric)!.label}
        </span>
      </div>
      <div className="px-3 pb-2 pt-3 sm:px-4">
        <LineChart
          series={series}
          metric={metric}
          names={{ visitors: "Visitors", pageviews: "Views" }}
          height={260}
          label={(i) => bucketLabel(series[i]!.t, interval, timeZone)}
          title={(i) => bucketTitle(series[i]!.t, interval, timeZone)}
        />
      </div>
      <ZoneFootnote zone={zoneLabel ?? "the site's time zone"} />
    </section>
  );
}
