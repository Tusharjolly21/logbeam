"use client";

import { useState, type ReactNode } from "react";
import { formatCount, formatRate } from "@/lib/format";
import { formatPosition } from "@/lib/search-console/view";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "../bar-track";
import { EmptyState } from "../card";
import { ChevronDownIcon, CursorIcon, EyeIcon, InboxIcon, ListIcon, TargetIcon } from "../icons";
import { PageOpenLink } from "../page-open-link";
import type { DisplayRow } from "./rows";

const HEAD = "inline-flex w-full items-center gap-1.5 [&>svg]:size-[13px] [&>svg]:shrink-0";

/**
 * A ranked Search Console list (searches, pages, countries, devices): the name on a bar sized by clicks, then
 * clicks, impressions, click rate and position. Phones keep clicks and position. Long lists show the top rows
 * with a button for the rest.
 */
export function SearchTable({
  rows,
  keyLabel,
  keyIcon,
  first = 10,
  positions: hasPositions = true,
  compact = false,
  empty,
}: {
  /** Rows from displayRows (rows.ts). */
  rows: readonly DisplayRow[];
  keyLabel: string;
  keyIcon: ReactNode;
  first?: number;
  /** False for AI answers, which have no position. */
  positions?: boolean;
  /** For half-width cards: only clicks and impressions, so names keep room to read. */
  compact?: boolean;
  empty: { title: string; text: string };
}) {
  const [all, setAll] = useState(false);
  const positions = hasPositions && !compact;
  if (rows.length === 0)
    return (
      <EmptyState icon={<InboxIcon />} title={empty.title}>
        {empty.text}
      </EmptyState>
    );
  const max = Math.max(1, ...rows.map((r) => r.clicks || r.impressions / 100));
  const shown = all ? rows : rows.slice(0, first);
  return (
    <>
      <table className="mt-4 w-full table-fixed text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">
              <span className={HEAD}>
                {keyIcon}
                {keyLabel}
              </span>
            </th>
            <th className="w-[4.5rem] pb-2 text-right font-medium sm:w-20">
              <span className={`${HEAD} justify-end`}>
                <CursorIcon />
                Clicks
              </span>
            </th>
            <th className={`w-24 pb-2 text-right font-medium ${compact ? "" : "max-sm:hidden"}`}>
              <span className={`${HEAD} justify-end`}>
                <EyeIcon />
                Impressions
              </span>
            </th>
            {!compact && (
              <th className="w-20 pb-2 text-right font-medium max-md:hidden">
                <span className={`${HEAD} justify-end`}>
                  <TargetIcon />
                  Click rate
                </span>
              </th>
            )}
            {positions && (
              <th className="w-16 pb-2 text-right font-medium sm:w-20" title="Average position, 1 being the top result">
                <span className={`${HEAD} justify-end`}>
                  <ListIcon />
                  Position
                </span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const { text, url } = r;
            return (
              <tr key={r.key} className="group">
                <td className="py-[3px] pr-3">
                  <div className="relative h-8">
                    <BarTrack percent={barPercent(r.clicks || r.impressions / 100, max)} />
                    <div className="relative flex h-8 items-center gap-2 px-2.5">
                      {r.mark}
                      <span className="block min-w-0 truncate" title={text}>
                        {text}
                      </span>
                      {url && <PageOpenLink url={url} label={text} />}
                    </div>
                  </div>
                </td>
                <td className="tabular text-right font-medium">{formatCount(r.clicks)}</td>
                <td className={`tabular text-right text-muted ${compact ? "" : "max-sm:hidden"}`}>{formatCount(r.impressions)}</td>
                {!compact && <td className="tabular text-right text-muted max-md:hidden">{formatRate(r.ctr)}</td>}
                {positions && <td className="tabular text-right text-muted">{formatPosition(r.position)}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > first && (
        <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="btn btn-sm mt-3 gap-1.5">
          {all ? "Show fewer" : `Show all ${rows.length}`}
          <ChevronDownIcon width={14} height={14} className={`transition-transform ${all ? "rotate-180" : ""}`} />
        </button>
      )}
    </>
  );
}
