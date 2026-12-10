"use client";

import { useState, type ReactNode } from "react";
import { ZoneFootnote } from "./zone-footnote";
import { bucketLabel, bucketTitle, formatCount, formatRate } from "@/lib/format";
import type { GoalPoint } from "@/lib/goals/detail";
import type { Interval } from "@/lib/range";
import { CountUp } from "./count-up";
import { CheckIcon, PeopleIcon, TargetIcon } from "./icons";
import { Kpi, KpiStrip } from "./kpi";
import { LineChart } from "./line-chart";

type Metric = "visitors" | "conversions";
const METRICS: { key: Metric; label: string; icon: ReactNode; hint: string }[] = [
  { key: "visitors", label: "Visitors who did it", icon: <PeopleIcon />, hint: "Unique visitors who completed the goal (daily unique, like the overview)." },
  { key: "conversions", label: "Completions", icon: <CheckIcon />, hint: "Every matching page view or event, so one visitor can complete it more than once." },
];

const NAMES = { visitors: "Visitors who did it", pageviews: "Completions" } as const;

/**
 * Headline figures and the chart of a goal, in one card. The visitor and conversion figures pick what the chart
 * plots; the rate tile compares visitors who did it with all visitors in the period.
 */
export function GoalOverview({
  series,
  visitors,
  conversions,
  totalVisitors,
  rate,
  change,
  interval,
  timeZone,
  zoneLabel,
  settingsHref,
}: {
  series: GoalPoint[];
  visitors: number;
  conversions: number;
  totalVisitors: number;
  rate: number | null;
  change: { visitors: number | null; conversions: number | null; rate: number | null };
  interval: Interval;
  timeZone: string;
  /** The time zone in words, "India Standard Time (UTC+5:30)", for the line under the chart. */
  zoneLabel?: string;
  /** Where the time zone is changed, for people who may change it. */
  settingsHref?: string;
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const totals = { visitors, conversions };
  // The chart plots `visitors` or `pageviews`, so conversions travel in the pageviews slot.
  const points = series.map((p) => ({ visitors: p.visitors, pageviews: p.conversions }));
  return (
    <section className="card overflow-hidden">
      <KpiStrip columns={4}>
        {METRICS.map((m) => (
          <Kpi
            variant="cell"
            key={m.key}
            label={m.label}
            icon={m.icon}
            value={<CountUp value={totals[m.key]} format={formatCount} />}
            change={change[m.key]}
            onSelect={() => setMetric(m.key)}
            active={metric === m.key}
            hint={m.hint}
          />
        ))}
        <Kpi
          variant="cell"
          label="Completion rate"
          icon={<TargetIcon />}
          hint="Visitors who did it divided by all visitors in the period."
          value={rate === null ? "–" : <CountUp value={Math.round(rate * 10_000)} format={(n) => formatRate(n / 10_000)} />}
          change={change.rate}
        />
        <Kpi variant="cell" label="All visitors" icon={<PeopleIcon />} hint="Unique visitors in the period (daily unique), the rate's base." value={<CountUp value={totalVisitors} format={formatCount} />} change={null} />
      </KpiStrip>
      <div className="px-4 pt-4 sm:px-5">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
          <span aria-hidden className="size-2 rounded-full bg-accent" />
          {METRICS.find((m) => m.key === metric)!.label}
        </span>
      </div>
      <div className="px-3 pb-2 pt-3 sm:px-4">
        <LineChart
          series={points}
          metric={metric === "visitors" ? "visitors" : "pageviews"}
          names={NAMES}
          height={260}
          label={(i) => bucketLabel(series[i]!.t, interval, timeZone)}
          title={(i) => bucketTitle(series[i]!.t, interval, timeZone)}
        />
      </div>
      <ZoneFootnote zone={zoneLabel ?? "the site's time zone"} settingsHref={settingsHref} />
    </section>
  );
}
