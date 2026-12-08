"use client";

import { useReducedMotion } from "framer-motion";
import { useMemo, useRef, useState, type ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { formatCount, formatRate, percentChange } from "@/lib/format";
import { HERO_RANGES, heroData, type HeroRange, type HeroRow } from "@/lib/marketing/demo";
import { BarList } from "../bar-list";
import { CountUp } from "../count-up";
import { BounceIcon, ChevronDownIcon, CoinIcon, EyeIcon, FileIcon, GlobeIcon, LayersIcon, LinkIcon, PeopleIcon } from "../icons";
import { IconTile } from "../icon-tile";
import { Kpi } from "../kpi";
import { LineChart, type ChartMetric } from "../line-chart";
import { BrandGlyph } from "../row-glyph";
import { Segmented } from "../segmented";
import { TABS } from "../site-tabs";
import { useOnScreen, useTicker } from "./reveal";

const money = (cents: number) => `$${formatCount(Math.round(cents / 100))}`;
const ORDER: HeroRange[] = HERO_RANGES.map((r) => r.key);

/**
 * The real dashboard's overview, built from the same components (KPI trays, line chart, bar lists,
 * segmented control) and fed with seeded sample data. It is live: pick a range or a metric, hover
 * the chart. Until someone touches it, it steps through the ranges on its own while on screen.
 */
export function HeroDashboard() {
  const [range, setRange] = useState<HeroRange>("30d");
  const [metric, setMetric] = useState<ChartMetric>("visitors");
  const [online, setOnline] = useState(38);
  const touched = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const visible = useOnScreen(root);
  const data = useMemo(() => heroData(range), [range]);

  useTicker(visible && !reduce, 5200, () => {
    if (!touched.current) setRange((r) => ORDER[(ORDER.indexOf(r) + 1) % ORDER.length]!);
  });
  useTicker(visible && !reduce, 2600, () => setOnline((n) => Math.min(64, Math.max(24, n + Math.round(Math.random() * 6 - 3)))));

  const touch = () => {
    touched.current = true;
  };
  const { totals: t, previous: p } = data;
  const mark = (rows: HeroRow[]) => (key: string) => {
    const brand = rows.find((r) => r.label === key)?.brand;
    return brand ? <BrandGlyph id={brand} /> : <GlobeIcon width={16} height={16} className="shrink-0 text-muted" />;
  };

  return (
    <div ref={root} onPointerDownCapture={touch} onKeyDownCapture={touch} className="flex bg-surface-0 text-left">
      <Sidebar />
      <div className="min-w-0 flex-1 p-3 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--tone-teal)_20%,var(--surface-1))] text-[var(--tone-teal)]" aria-hidden>
                <GlobeIcon width={13} height={13} />
              </span>
              <span className="truncate font-semibold">acme.dev</span>
              <span aria-hidden className="hidden text-muted sm:inline">/</span>
              <span className="hidden items-center gap-1 text-muted sm:inline-flex">
                <OverviewGlyph width={14} height={14} />
                Overview
              </span>
            </div>
            <span className="chip hidden sm:inline-flex">Sample data</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--good)_12%,transparent)] px-2.5 py-1 text-xs font-medium text-good">
              <span className="relative flex size-1.5" aria-hidden>
                <span className="live-ping absolute inline-flex size-full rounded-full bg-good" />
                <span className="relative inline-flex size-1.5 rounded-full bg-good" />
              </span>
              <span className="tabular">
                <CountUp value={online} format={String} /> online
              </span>
            </span>
          </div>
          <Segmented label="Date range" items={HERO_RANGES.map((r) => ({ key: r.key, label: r.label }))} value={range} onChange={(k) => setRange(k as HeroRange)} />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 [&>*]:min-w-0">
          <Kpi
            label="Unique visitors"
            icon={<PeopleIcon />}
            value={<CountUp value={t.visitors} format={formatCount} />}
            change={percentChange(t.visitors, p.visitors)}
            onSelect={() => setMetric("visitors")}
            active={metric === "visitors"}
            hint="Show unique visitors in the chart"
          />
          <Kpi
            label="Pageviews"
            icon={<EyeIcon />}
            value={<CountUp value={t.pageviews} format={formatCount} />}
            change={percentChange(t.pageviews, p.pageviews)}
            onSelect={() => setMetric("pageviews")}
            active={metric === "pageviews"}
            hint="Show pageviews in the chart"
          />
          <Kpi
            label="Bounce rate"
            icon={<BounceIcon />}
            value={<CountUp value={Math.round(t.bounceRate * 1000)} format={(n) => formatRate(n / 1000)} />}
            change={percentChange(Math.round(t.bounceRate * 1000), Math.round(p.bounceRate * 1000))}
            lowerIsBetter
          />
          <Kpi label="Revenue" icon={<CoinIcon />} value={<CountUp value={t.revenueCents} format={money} />} change={percentChange(t.revenueCents, p.revenueCents)} />
        </div>

        <section className="card mt-3 overflow-hidden">
          <div className="flex items-center gap-2 px-4 pt-4 text-xs font-medium text-muted sm:px-5">
            <span aria-hidden className="size-2 rounded-full bg-accent" />
            {metric === "visitors" ? "Unique visitors" : "Pageviews"}
          </div>
          <div className="px-2 pb-2 pt-2 sm:px-4">
            <LineChart
              series={data.points}
              metric={metric}
              height={240}
              label={(i) => data.points[i]!.label}
              title={(i) => data.points[i]!.label}
              description=", sample data"
            />
          </div>
        </section>

        <div className="mt-3 hidden gap-3 md:grid md:grid-cols-2">
          <section className="card p-5">
            <PanelTitle icon={<FileIcon />} tone="blue">Top pages</PanelTitle>
            <BarList rows={rows(data.pages, 2.6)} keyLabel="Page" emptyLabel="(none)" tone="blue" countIcon={<EyeIcon />} />
          </section>
          <section className="card p-5">
            <PanelTitle icon={<LinkIcon />} tone="red">Top sources</PanelTitle>
            <BarList rows={rows(data.sources, 2.4)} keyLabel="Source" emptyLabel="Direct / none" tone="red" mark={mark(data.sources)} countIcon={<EyeIcon />} />
          </section>
        </div>
      </div>
    </div>
  );
}

const OverviewGlyph = TABS[0]!.icon;

function PanelTitle({ icon, tone, children }: { icon: ReactNode; tone: Tone; children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2.5 font-display text-base font-semibold tracking-tight">
      <IconTile size="sm" tone={tone}>
        {icon}
      </IconTile>
      {children}
    </h3>
  );
}

/**
 * The app's sections as an icon sidebar beside the report. Only the look: the items are not links,
 * because the preview has nowhere to go. Shown on wide screens only.
 */
function Sidebar() {
  return (
    <aside aria-hidden className="hidden w-48 shrink-0 flex-col gap-4 border-r border-line bg-surface-1 p-3 lg:flex">
      <div className="flex items-center gap-2 rounded-xl border border-line px-2.5 py-2 text-[0.8125rem] font-medium">
        <span className="flex size-5 items-center justify-center rounded-md bg-ink text-surface-0">
          <LayersIcon width={11} height={11} />
        </span>
        <span className="flex-1 truncate">Acme Inc.</span>
        <ChevronDownIcon width={13} height={13} className="text-muted" />
      </div>
      <div>
        <p className="px-2.5 pb-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.08em] text-muted">acme.dev</p>
        <ul className="space-y-0.5 text-[0.8125rem]">
          {TABS.map((t, i) => (
            <li key={t.path} className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 ${i === 0 ? "bg-tray font-medium text-ink" : "text-muted"}`}>
              <t.icon width={15} height={15} className={i === 0 ? "text-accent" : ""} />
              {t.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-auto flex items-center gap-2 px-2.5 py-2 text-[0.8125rem] text-muted">
        <GlobeIcon width={15} height={15} />
        <span className="truncate">2 websites</span>
      </div>
    </aside>
  );
}

function rows(list: HeroRow[], viewsPerVisitor: number) {
  return list.map((r) => ({ key: r.label, visitors: r.visitors, count: Math.round(r.visitors * viewsPerVisitor) }));
}
