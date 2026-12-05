import Link from "next/link";
import { formatCount } from "@/lib/format";
import { EmptyState } from "./card";
import { InboxIcon } from "./icons";

export interface BarRow {
  key: string;
  visitors: number;
  /** Page views or events, shown in the last column. */
  count: number;
}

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
}: {
  rows: BarRow[];
  keyLabel: string;
  emptyLabel: string;
  label?: (key: string) => string | null;
  countLabel?: string;
  href?: (key: string) => string;
}) {
  if (rows.length === 0) return <EmptyState icon={<InboxIcon />} title="No data for this period">Try a longer date range.</EmptyState>;
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <table className="mt-4 w-full table-fixed text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">{keyLabel}</th>
          <th className="w-20 pb-2 text-right font-medium">Visitors</th>
          <th className="w-20 pb-2 text-right font-medium">{countLabel}</th>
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
                    className="anim-bar absolute inset-y-0 left-0 rounded-lg transition-[width,background-color] duration-500 ease-out group-hover:brightness-110"
                    style={{ width: `${Math.max(2, (r.visitors / max) * 100)}%`, background: "linear-gradient(90deg, var(--bar-strong), var(--bar))" }}
                  />
                  {href ? (
                    <Link href={href(r.key)} scroll={false} className="relative block truncate px-2.5 leading-8 hover:underline" title={text ?? emptyLabel}>
                      {text ?? <span className="text-muted">{emptyLabel}</span>}
                    </Link>
                  ) : (
                    <span className="relative block truncate px-2.5 leading-8" title={text ?? emptyLabel}>
                      {text ?? <span className="text-muted">{emptyLabel}</span>}
                    </span>
                  )}
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
              <td className="tabular text-right text-muted">{formatCount(r.count)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
