"use client";

import { useState } from "react";
import { axisLabel, bucketTitle, formatCount, formatRate, percentChange } from "@/lib/format";
import { formatPosition, rateChange, scopeTitle, type ScopeKey } from "@/lib/search-console/view";
import type { SearchInterval, SearchReport, ScopeReport } from "@/lib/search-console/report";
import { BrandMark } from "../brand-chip";
import { CountUp } from "../count-up";
import { AssistantIcon, CursorIcon, EyeIcon, ListIcon, TargetIcon } from "../icons";
import { Kpi, KpiStrip } from "../kpi";
import { LineChart } from "../line-chart";
import { Segmented } from "../segmented";

type Metric = "clicks" | "impressions";

const iso = (day: string) => `${day}T00:00:00Z`;

/**
 * The Search report's top card: Google's clicks, impressions, click rate and position for the period, over time.
 * A switch shows the same for AI Overviews and AI Mode only, where Google has those numbers.
 */
export function SearchChart({ report }: { report: SearchReport }) {
  const [scope, setScope] = useState<ScopeKey>("all");
  const [metric, setMetric] = useState<Metric>("clicks");
  const data: ScopeReport = scope === "ai" && report.ai ? report.ai : report.all;
  const ai = scope === "ai";
  const interval: SearchInterval = report.interval;
  const times = data.series.map((p) => iso(p.day));
  const count = (n: number) => <CountUp value={n} format={formatCount} />;

  return (
    <section className="card overflow-hidden">
      {report.ai && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
          <Segmented
            label="Which Google results"
            value={scope}
            onChange={(k) => setScope(k as ScopeKey)}
            items={[
              { key: "all", label: scopeTitle("all"), icon: <BrandMark id="google" size={13} /> },
              { key: "ai", label: scopeTitle("ai"), icon: <AssistantIcon /> },
            ]}
          />
          <p className="text-xs text-muted">{ai ? "AI Overviews and AI Mode, counted together by Google." : "Every Google result, AI answers included."}</p>
        </div>
      )}
      <KpiStrip columns={4}>
        <Kpi
          label="Clicks"
          icon={<CursorIcon />}
          value={count(data.totals.clicks)}
          change={percentChange(data.totals.clicks, data.previous.clicks)}
          onSelect={() => setMetric("clicks")}
          active={metric === "clicks"}
          hint="People who clicked through to your site. Show them in the chart."
        />
        <Kpi
          label="Impressions"
          icon={<EyeIcon />}
          value={count(data.totals.impressions)}
          change={percentChange(data.totals.impressions, data.previous.impressions)}
          onSelect={() => setMetric("impressions")}
          active={metric === "impressions"}
          hint="Times one of your pages was shown in Google's results. Show them in the chart."
        />
        <Kpi label="Click rate" icon={<TargetIcon />} value={formatRate(data.totals.ctr)} change={rateChange(data.totals.ctr, data.previous.ctr)} hint="Clicks divided by impressions (CTR)." />
        <Kpi
          label="Average position"
          icon={<ListIcon />}
          value={ai ? "–" : formatPosition(data.totals.position)}
          // A lower position is better: 1 is the top of the page.
          change={ai || data.totals.position === null || data.previous.position === null ? null : percentChange(data.totals.position, data.previous.position)}
          lowerIsBetter
          hint={ai ? "Google gives no position for AI answers." : "Where your pages showed on average, 1 being the top result."}
        />
      </KpiStrip>
      <div className="px-2 pb-2 pt-4 sm:px-3">
        <LineChart
          series={data.series.map((p) => ({ visitors: p.clicks, pageviews: p.impressions }))}
          metric={metric === "clicks" ? "visitors" : "pageviews"}
          names={{ visitors: ai ? "Clicks from AI answers" : "Clicks", pageviews: ai ? "Shown in AI answers" : "Impressions" }}
          label={(i) => axisLabel(times, i, interval, "UTC")}
          title={(i) => (times[i] ? bucketTitle(times[i]!, interval, "UTC") : "")}
          inProgress={report.incompleteFrom !== null}
          description={ai ? ", AI answers on Google" : ", Google Search"}
          height={260}
        />
      </div>
    </section>
  );
}
