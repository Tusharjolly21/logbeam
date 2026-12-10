import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { formatCount, formatRate } from "@/lib/format";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "./bar-track";
import { EmptyState } from "./card";
import { PageOpenLink } from "./page-open-link";
import { InboxIcon, PersonIcon } from "./icons";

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
  href,
  external,
  mark,
  keyIcon,
  countIcon,
  rateLabel,
}: {
  rows: BarRow[];
  keyLabel: string;
  emptyLabel: string;
  label?: (key: string) => string | null;
  /** The period's unique visitors: hovering a row shows its share of them at the end of its bar. */
  shareOf?: number;
  countLabel?: string;
  href?: (key: string) => string;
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
}) {
  if (rows.length === 0) return <EmptyState icon={<InboxIcon />} title="No data for this period">Try a longer date range.</EmptyState>;
  const max = Math.max(1, ...rows.map((r) => r.visitors));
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
          <th className="w-24 pb-2 text-right font-medium">
            <span className={`${HEAD} justify-end`}>
              <PersonIcon />
              Visitors
            </span>
          </th>
          <th className="w-20 pb-2 text-right font-medium">
            <span className={`${HEAD} justify-end`}>
              {countIcon}
              {countLabel}
            </span>
          </th>
          {rateLabel && <th className="w-20 pb-2 text-right font-medium">{rateLabel}</th>}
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
                      <Link href={href(r.key)} scroll={false} className="block min-w-0 truncate hover:underline" title={text ?? emptyLabel}>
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
              <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
              <td className="tabular text-right text-muted">{formatCount(r.count)}</td>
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
