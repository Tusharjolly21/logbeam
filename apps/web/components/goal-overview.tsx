"use client";

import { useState, type ReactNode } from "react";
import { bucketLabel, bucketTitle, formatCount, formatRate } from "@/lib/format";
import type { GoalPoint } from "@/lib/goals/detail";
import type { Interval } from "@/lib/range";
import { CountUp } from "./count-up";
import { CheckIcon, PeopleIcon, TargetIcon } from "./icons";
import { Kpi } from "./kpi";
import { LineChart } from "./line-chart";

type Metric = "visitors" | "conversions";
const METRICS: { key: Metric; label: string; icon: ReactNode; hint: string }[] = [
  { key: "visitors", label: "Converting visitors", icon: <PeopleIcon />, hint: "Unique visitors who completed the goal (daily unique, like the overview)." },
  { key: "conversions", label: "Conversions", icon: <CheckIcon />, hint: "Every matching page view or event, so one visitor can convert more than once." },
];

const NAMES = { visitors: "Converting visitors", pageviews: "Conversions" } as const;

/**
 * Headline tiles and the chart of a goal. The visitor and conversion tiles pick what the chart
 * plots; the rate tile compares converting visitors with all visitors in the period.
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
}: {
  series: GoalPoint[];
  visitors: number;
  conversions: number;
  totalVisitors: number;
  rate: number | null;
  change: { visitors: number | null; conversions: number | null; rate: number | null };
  interval: Interval;
  timeZone: string;
}) {
  const [metric, setMetric] = useState<Metric>("visitors");
  const totals = { visitors, conversions };
  // The chart plots `visitors` or `pageviews`, so conversions travel in the pageviews slot.
  const points = series.map((p) => ({ visitors: p.visitors, pageviews: p.conversions }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>*]:min-w-0">
        {METRICS.map((m) => (
          <Kpi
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
          label="Conversion rate"
          icon={<TargetIcon />}
          hint="Converting visitors divided by all visitors in the period."
          value={rate === null ? "–" : <CountUp value={Math.round(rate * 10_000)} format={(n) => formatRate(n / 10_000)} />}
          change={change.rate}
        />
        <Kpi label="All visitors" icon={<PeopleIcon />} hint="Unique visitors in the period (daily unique), the rate's base." value={<CountUp value={totalVisitors} format={formatCount} />} change={null} />
      </div>
      <section className="card overflow-hidden">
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
        <p className="border-t border-line px-5 py-3 text-xs text-muted">Change compares with the previous period, up to the same point in time. Days and hours are in the site's time zone.</p>
      </section>
    </div>
  );
}
