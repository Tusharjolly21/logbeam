import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { formatCount, formatRate } from "@/lib/format";
import { rowChangeText, type RowChange } from "@/lib/stats/compare";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "./bar-track";
import { EmptyState } from "./card";
import { PageOpenLink } from "./page-open-link";
import { ArrowDownIcon, ArrowUpIcon, InboxIcon, PersonIcon } from "./icons";

export interface BarRow {
  key: string;
  visitors: number;
  /** Page views or events, shown in the count column. */
  count: number;
  /** Conversion rate 0..1 (null when unknown), shown in a last column when the list has `rateLabel`. */
  rate?: number | null;
}

/** Column title with an optional 13px icon. */
const HEAD = "inline-flex w-full items-center gap-1.5 [&>svg]:size-[13px] [&>svg]:shrink-0";

/**
 * Ranked table with a proportional bar behind each label. Value at the bar end.
 * `label` turns a stored value into display text; null means "show emptyLabel".
 * `href` makes each label a link (drill-down).
 */
export function BarList({
  rows,
  keyLabel,
  emptyLabel,
  label = (key) => key || null,
  shareOf,
  countLabel = "Views",
  countText,
  href,
  opensPage,
  external,
  mark,
  keyIcon,
  countIcon,
  rateLabel,
  change,
}: {
  rows: BarRow[];
  keyLabel: string;
  emptyLabel: string;
  label?: (key: string) => string | null;
  /** The period's unique visitors: hovering a row shows its share of them at the end of its bar. */
  shareOf?: number;
  countLabel?: string;
  /** What the count column shows instead of the count (revenue on the Entry pages tab). */
  countText?: (row: BarRow) => ReactNode;
  href?: (key: string) => string;
  /** Rows whose link opens another page (a page report) rather than filtering this one, so it starts at the top. */
  opensPage?: (key: string) => boolean;
  /** The live page a row stands for (pages reports): adds a small icon after the label that opens it. */
  external?: (key: string) => string | null;
  /** Ignored since the Dec 9 redesign: every bar is the same quiet fill (--bar-fill). */
  tone?: Tone;
  /** Small tile shown before a label. */
  mark?: (key: string) => ReactNode;
  /** Line icons in the column headers, before the key and count titles. */
  keyIcon?: ReactNode;
  countIcon?: ReactNode;
  /** Adds a rate column with this title (e.g. "Conv. rate"), filled from each row's `rate`. */
  rateLabel?: string;
  /** While comparing with the previous period: how each row's visitors moved, shown as a small mark after them. */
  change?: (key: string) => RowChange | undefined;
}) {
  if (rows.length === 0) return <EmptyState icon={<InboxIcon />} title="No data for this period">Try a longer date range.</EmptyState>;
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  // On phones the plain count (pageviews, events) gives way so names keep room to read;
  // a custom count (revenue, time) is the point of the card and stays.
  const countCell = countText ? "" : "max-sm:hidden";
  return (
    <table className="mt-4 w-full table-fixed text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">
            <span className={HEAD}>
              {keyIcon}
              {keyLabel}
            </span>
          </th>
          <th className={`${change ? "w-28 sm:w-32" : "w-[4.5rem] sm:w-24"} pb-2 text-right font-medium`}>
            <span className={`${HEAD} justify-end`}>
              <PersonIcon />
              Visitors
            </span>
          </th>
          <th className={`${countCell} w-20 pb-2 text-right font-medium`}>
            <span className={`${HEAD} justify-end`}>
              {countIcon}
              {countLabel}
            </span>
          </th>
          {rateLabel && <th className="w-16 pb-2 text-right font-medium sm:w-20">{rateLabel}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const text = label(r.key);
          return (
            <tr key={r.key} className="group">
              <td className="py-[3px] pr-3">
                <div className="relative h-8">
                  <BarTrack percent={barPercent(r.visitors, max)} />
                  <div className="relative flex h-8 items-center gap-2 px-2.5">
                    {mark?.(r.key)}
                    {href ? (
                      <Link href={href(r.key)} scroll={!!opensPage?.(r.key)} className="block min-w-0 truncate hover:underline" title={text ?? emptyLabel}>
                        {text ?? <span className="text-muted">{emptyLabel}</span>}
                      </Link>
                    ) : (
                      <span className="block min-w-0 truncate" title={text ?? emptyLabel}>
                        {text ?? <span className="text-muted">{emptyLabel}</span>}
                      </span>
                    )}
                    {external && <PageOpenLink url={external(r.key)} label={text ?? emptyLabel} />}
                    {shareOf !== undefined && <Share visitors={r.visitors} total={shareOf} />}
                  </div>
                </div>
              </td>
              <td className="tabular text-right font-medium">
                {change ? (
                  <span className="inline-flex items-center justify-end gap-1">
                    {formatCount(r.visitors)}
                    <ChangeMark change={change(r.key)} />
                  </span>
                ) : (
                  formatCount(r.visitors)
                )}
              </td>
              <td className={`${countCell} tabular text-right text-muted`}>{countText ? countText(r) : formatCount(r.count)}</td>
              {rateLabel && (
                <td className="tabular text-right font-medium">{formatRate(r.rate ?? null)}</td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** A row's share of the period's visitors, faded in at the end of its bar on hover or keyboard focus. */
function Share({ visitors, total }: { visitors: number; total: number }) {
  return (
    <span className="tabular ml-auto shrink-0 pl-2 text-xs text-muted opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100">
      {formatRate(total > 0 ? visitors / total : 0)}
    </span>
  );
}

/** A row's move against the previous period: a green up or red down arrow, "New", or a blank of the same width. */
export function ChangeMark({ change }: { change: RowChange | undefined }) {
  const box = "inline-flex w-8 shrink-0 items-center justify-center";
  if (!change || (change.kind === "change" && change.percent === 0)) return <span className={box} aria-hidden />;
  const text = rowChangeText(change);
  if (change.kind === "new")
    return (
      <span className={box} title={text}>
        <span className="rounded px-1 text-[10px] font-medium leading-4 text-accent ring-1 ring-inset ring-[color-mix(in_oklab,var(--accent)_35%,transparent)]">New</span>
        <span className="sr-only">{text}</span>
      </span>
    );
  const Arrow = change.percent > 0 ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span className={`${box} ${change.percent > 0 ? "text-good" : "text-critical"}`} title={text}>
      <Arrow width={12} height={12} strokeWidth={2} aria-hidden />
      <span className="sr-only">{text}</span>
    </span>
  );
}
