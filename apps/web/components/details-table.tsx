"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { searchRows } from "@/lib/dashboard/details";
import type { Tone } from "@/lib/dashboard/marks";
import { formatCount } from "@/lib/format";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "./bar-track";
import { PageOpenLink } from "./page-open-link";
import { EyeIcon, PersonIcon, SearchIcon } from "./icons";

export interface DetailsTableRow {
  key: string;
  /** Display text; null shows the tab's empty label ("Direct / none"). */
  label: string | null;
  /** Filters the report by this row, or opens its page report. */
  href: string;
  /** The link opens another page (a page report), so it starts at the top instead of keeping the scroll. */
  opensPage?: boolean;
  /** The live page this row stands for, opened by a small icon after the label; null for none. */
  external?: string | null;
  mark: ReactNode;
  visitors: number;
  pageviews: number;
  percent: number;
}

const HEAD = "inline-flex items-center gap-1.5 [&>svg]:size-[13px] [&>svg]:shrink-0";

/** The full ranked list of one breakdown, with a search box that narrows it as you type. */
export function DetailsTable({ rows, keyLabel, emptyLabel }: { rows: DetailsTableRow[]; keyLabel: string; emptyLabel: string; /** Ignored: bars share one quiet fill. */ tone?: Tone }) {
  const [query, setQuery] = useState("");
  const labels = useMemo(() => new Map(rows.map((r) => [r.key, r.label ?? emptyLabel])), [rows, emptyLabel]);
  const shown = useMemo(() => searchRows(rows, query, (key) => labels.get(key) ?? ""), [rows, query, labels]);
  const max = Math.max(1, ...rows.map((r) => r.visitors));
  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">Search {keyLabel.toLowerCase()}</span>
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${keyLabel.toLowerCase()}`} maxLength={200} className="field !py-1.5 !pl-9 !text-sm" />
      </label>
      {shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted" role="status">
          Nothing matches “{query.trim()}”.
        </p>
      ) : (
        <div className="tray overflow-hidden">
          <table className="dtable table-fixed">
            <thead>
              <tr>
                <th className="text-left">{keyLabel}</th>
                <th className="w-24 text-right max-sm:w-20">
                  <span className={`${HEAD} justify-end`}>
                    <PersonIcon />
                    Visitors
                  </span>
                </th>
                <th className="hidden w-16 text-right sm:table-cell">%</th>
                <th className="w-20 text-right max-sm:w-16">
                  <span className={`${HEAD} justify-end`}>
                    <EyeIcon />
                    Views
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="group">
                  <td className="relative">
                    <span aria-hidden className="absolute inset-x-1 inset-y-1">
                      <BarTrack percent={barPercent(r.visitors, max)} className="rounded-md" animate={false} />
                    </span>
                    <span className="relative flex min-w-0 items-center gap-2">
                      {r.mark}
                      <Link href={r.href} scroll={!!r.opensPage} className="block min-w-0 truncate hover:underline" title={r.label ?? emptyLabel}>
                        {r.label ?? <span className="text-muted">{emptyLabel}</span>}
                      </Link>
                      <PageOpenLink url={r.external ?? null} label={r.label ?? emptyLabel} />
                    </span>
                  </td>
                  <td className="tabular text-right font-medium">{formatCount(r.visitors)}</td>
                  <td className="tabular hidden text-right text-muted sm:table-cell">{r.percent.toFixed(1)}%</td>
                  <td className="tabular text-right text-muted">{formatCount(r.pageviews)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
