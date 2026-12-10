import type { ReactNode } from "react";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { formatMoney, formatRate } from "@/lib/format";
import type { BuyerRow, EventRow, RevenueShare } from "@/lib/revenue/insights";
import type { Dimension } from "@/lib/stats/dimensions";
import { Card } from "../card";
import { dimensionMark } from "../dimension-mark";

/** What a buyer's device, browser or OS is called in a sentence: "desktop users", "Chrome users". */
const NOUN: Record<"device" | "browser" | "os", string> = { device: "device", browser: "browser", os: "system" };

/**
 * "68% of revenue from Chrome users": the biggest value of one buyer dimension as a sentence, its
 * mark before it and the runner-up under it. Nothing when no buyer had a known value.
 */
export function ShareSentence({ dimension, rows, currency, remote }: { dimension: "device" | "browser" | "os"; rows: readonly RevenueShare[]; currency: string; remote: boolean }) {
  const known = rows.filter((r) => r.key !== "");
  const [top, next] = known;
  const name = (key: string) => dimensionLabel(dimension, key) ?? key;
  return (
    <section className="card flex items-center gap-4 p-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-tray [&_img]:!size-6 [&_svg]:!size-6">{top ? dimensionMark(dimension, top.key, { remote }) : null}</span>
      <div className="min-w-0">
        {top ? (
          <>
            <p className="font-display text-[0.9375rem] font-semibold leading-snug tracking-tight">
              {formatRate(top.share)} of revenue from {name(top.key)} users
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {formatMoney(top.cents, currency)}
              {next ? ` · ${formatRate(next.share)} from ${name(next.key)}` : ""}
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">Buyers&apos; {NOUN[dimension]} is not known yet.</p>
        )}
      </div>
    </section>
  );
}

/** One big figure with a line under it. */
export function BigFigure({ value, children, icon }: { value: string; children: ReactNode; icon: ReactNode }) {
  return (
    <section className="card flex flex-col justify-between gap-6 p-5">
      <span className="icon-tile flex size-8 items-center justify-center rounded-[10px] text-muted [&>svg]:size-4">{icon}</span>
      <div>
        <p className="tabular font-display text-4xl font-semibold tracking-tight">{value}</p>
        <p className="mt-1.5 text-sm leading-snug text-muted">{children}</p>
      </div>
    </section>
  );
}

function RankList({ title, rows, dimension, value, remote, empty }: { title: string; rows: readonly BuyerRow[]; dimension: Dimension; value: (r: BuyerRow) => string; remote: boolean; empty: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {rows.map((r) => (
            <li key={r.key} className="flex h-8 items-center gap-2.5 text-sm">
              {dimensionMark(dimension, r.key, { remote })}
              <span className="min-w-0 flex-1 truncate" title={r.key}>
                {dimensionLabel(dimension, r.key) ?? <span className="text-muted">{dimension === "country" ? "Unknown" : "Direct / none"}</span>}
              </span>
              <span className="tabular shrink-0 font-medium">{value(r)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Sources or countries side by side: where the money came from, and where visitors are likeliest to buy. */
export function RankCard({
  title,
  icon,
  dimension,
  byRevenue,
  byRate,
  currency,
  remote,
}: {
  title: string;
  icon: ReactNode;
  dimension: "source" | "country";
  byRevenue: readonly BuyerRow[];
  byRate: readonly BuyerRow[];
  currency: string;
  remote: boolean;
}) {
  return (
    <Card title={title} icon={icon} hint="Buyers are counted by their first visit in the 30 days before paying. Purchase rate is buyers out of visitors, shown from 10 visitors up.">
      <div className="mt-4 grid gap-6 sm:grid-cols-2">
        <RankList title="Most revenue" rows={byRevenue} dimension={dimension} value={(r) => formatMoney(r.cents, currency)} remote={remote} empty="No revenue yet." />
        <RankList title="Best purchase rate" rows={byRate} dimension={dimension} value={(r) => formatRate(r.rate ?? 0)} remote={remote} empty="Not enough visitors yet." />
      </div>
    </Card>
  );
}

/** Custom events buyers did before paying, with how many of the people who did them bought. */
export function EventsBeforeBuying({ rows, icon }: { rows: readonly EventRow[]; icon: ReactNode }) {
  return (
    <Card title="Done before buying" icon={icon} hint="Custom events buyers fired before paying. The rate is buyers out of everyone who did the event in this period.">
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No custom events from buyers yet. Track a few key actions (pricing viewed, demo booked) to see which ones lead to sales.</p>
      ) : (
        <ul className="mt-4 space-y-1">
          {rows.map((r) => (
            <li key={r.name} className="flex h-8 items-center gap-3 text-sm">
              <span className="min-w-0 flex-1 truncate font-mono text-[0.8125rem]" title={r.name}>
                {r.name}
              </span>
              <span className="tabular shrink-0 text-xs text-muted">
                {r.buyers} of {r.visitors}
              </span>
              <span className="tabular w-14 shrink-0 text-right font-medium">{formatRate(r.rate)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
