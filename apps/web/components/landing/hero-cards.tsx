import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, percentChange } from "@/lib/format";
import { heroData } from "@/lib/marketing/demo";
import { SAMPLE_VISITS } from "@/lib/marketing/hero-samples";
import type { ReactNode } from "react";
import { Delta } from "../kpi";
import { CoinIcon, GlobeIcon, PeopleIcon, PulseIcon } from "../icons";
import { IconTile } from "../icon-tile";
import { BrandGlyph } from "../row-glyph";

/** Small cards from the product, drawn with its own parts, resting on the hero globe. */

const CARD = "rounded-[18px] border border-line bg-surface-1 shadow-[0_1px_2px_rgb(0_0_0/0.04)]";

function Title({ icon, children, aside }: { icon: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5 px-4 pt-3.5">
      <IconTile size="sm" tone="blue">
        {icon}
      </IconTile>
      <span className="flex-1 text-sm font-medium">{children}</span>
      {aside}
    </div>
  );
}

function SourceMark({ brand }: { brand: (typeof SAMPLE_VISITS)[number]["brand"] }) {
  return brand ? <BrandGlyph id={brand} size={14} /> : <GlobeIcon width={14} height={14} className="text-muted" />;
}

/** "Live" list of the last few visits: country, page, and the source's logo. */
export function LiveVisitsCard({ count = 4, className = "", sampleNote = "" }: { count?: number; className?: string; /** Classes for a "Sample data" footer, e.g. to show it only where no other card says so. */ sampleNote?: string }) {
  return (
    <div className={`${CARD} pb-2 ${className}`}>
      <Title
        icon={<PulseIcon />}
        aside={
          <span className="inline-flex items-center gap-1.5 text-xs text-good">
            <span className="relative flex size-1.5">
              <span className="live-ping absolute inline-flex size-full rounded-full bg-good" />
              <span className="relative inline-flex size-1.5 rounded-full bg-good" />
            </span>
            48 online
          </span>
        }
      >
        Live
      </Title>
      <ul className="mt-2">
        {SAMPLE_VISITS.slice(0, count).map((v) => (
          <li key={v.page} className="flex items-center gap-3 px-4 py-2 text-[0.8125rem]">
            <span aria-hidden className="text-base leading-none">
              {countryFlag(v.country)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate">{v.page}</span>
              <span className="flex items-center gap-1.5 text-xs text-muted">
                <SourceMark brand={v.brand} />
                {v.source} · {countryName(v.country)}
              </span>
            </span>
            <span className="tabular text-xs text-muted">{v.ago}</span>
          </li>
        ))}
      </ul>
      {sampleNote && <p className={`px-4 pb-1 pt-1 text-xs text-muted ${sampleNote}`}>Sample data</p>}
    </div>
  );
}

/** Two headline figures for the last 30 days of sample data, at body size (no giant numbers). */
export function FiguresCard({ className = "" }: { className?: string }) {
  const { totals: t, previous: p } = heroData("30d");
  const rows = [
    { icon: <PeopleIcon />, label: "Visitors", value: formatCount(t.visitors), change: percentChange(t.visitors, p.visitors) },
    { icon: <CoinIcon />, label: "Revenue", value: `$${formatCount(Math.round(t.revenueCents / 100))}`, change: percentChange(t.revenueCents, p.revenueCents) },
  ];
  return (
    <div className={`${CARD} divide-y divide-line ${className}`}>
      <div className="flex items-center justify-between px-4 py-2.5 text-xs text-muted">
        <span>Last 30 days</span>
        <span className="chip">Sample data</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 px-4 py-3">
          <IconTile size="sm">{r.icon}</IconTile>
          <span className="flex-1 text-[0.8125rem] text-muted">{r.label}</span>
          <span className="tabular text-[0.9375rem] font-medium">{r.value}</span>
          {r.change !== null && <Delta change={r.change} />}
        </div>
      ))}
    </div>
  );
}
