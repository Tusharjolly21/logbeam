import Link from "next/link";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/dashboard/marks";
import { formatCount, formatRate } from "@/lib/format";
import { EmptyState } from "./card";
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
  countLabel = "Views",
  href,
  tone = "blue",
  mark,
  keyIcon,
  countIcon,
  rateLabel,
}: {
  rows: BarRow[];
  keyLabel: string;
  emptyLabel: string;
  label?: (key: string) => string | null;
  countLabel?: string;
  href?: (key: string) => string;
  /** Colour of the bars. Each overview panel has its own, so they are told apart at a glance. */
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
                  <div
                    className="anim-bar absolute inset-y-0 left-0 rounded-lg transition-[width,filter] duration-500 ease-out group-hover:brightness-95"
                    style={{ width: `${Math.max(2, (r.visitors / max) * 100)}%`, background: `color-mix(in srgb, var(--tone-${tone}) var(--bar-mix), transparent)` }}
                  />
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
                  </div>
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
              <td className="tabular text-right text-muted">{formatCount(r.count)}</td>
              {rateLabel && (
                <td className="text-right">
                  <span className="tabular inline-block rounded-full bg-good/10 px-2 py-0.5 text-xs font-semibold text-good">{formatRate(r.rate ?? null)}</span>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
