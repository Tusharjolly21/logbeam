import Link from "next/link";
import type { ReactNode } from "react";
import { formatCount, formatRate } from "@/lib/format";
import { pageLabel } from "@/lib/journeys/page-label";
import { pageUrl } from "@/lib/dashboard/page-url";
import { OUTSIDE, type FlowRow } from "@/lib/stats/page-flow";
import { barPercent } from "@/lib/ui/bar";
import { BarTrack } from "../bar-track";
import { EmptyState } from "../card";
import { PageOpenLink } from "../page-open-link";
import { EnterIcon, FileIcon, LogoutIcon, RouteIcon } from "../icons";

/** How the "outside" row reads on each side: people arrived from another site, or left the site. */
const OUTSIDE_ROW: Record<"previous" | "next", { label: string; icon: ReactNode }> = {
  previous: { label: "Arrived from outside", icon: <EnterIcon /> },
  next: { label: "Left the site", icon: <LogoutIcon /> },
};

/**
 * The pages just before (or after) one page, each with how often and its share, the busiest first. Every
 * page opens its own report, so people can walk the site one page at a time.
 */
export function FlowList({
  side,
  rows,
  total,
  reportHref,
  siteDomain,
}: {
  side: "previous" | "next";
  rows: readonly FlowRow[];
  /** What the shares are out of: the times the report's page was seen. */
  total: number;
  reportHref: (path: string) => string;
  siteDomain: string;
}) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<RouteIcon />} title="No visits to this page in this period">
        Try a longer date range.
      </EmptyState>
    );
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <table className="mt-4 w-full table-fixed text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="pb-2 text-left font-medium">{side === "previous" ? "Came from" : "Went to"}</th>
          <th className="w-20 pb-2 text-right font-medium">Times</th>
          <th className="w-16 pb-2 text-right font-medium">Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const outside = r.key === OUTSIDE ? OUTSIDE_ROW[side] : null;
          const label = outside ? outside.label : pageLabel(r.key);
          return (
            <tr key={r.key} className="group">
              <td className="py-[3px] pr-3">
                <div className="relative h-8">
                  <BarTrack percent={barPercent(r.count, max)} />
                  <div className="relative flex h-8 items-center gap-2 px-2.5 [&>svg]:size-[14px] [&>svg]:shrink-0 [&>svg]:text-muted">
                    {outside ? (
                      <>
                        {outside.icon}
                        <span className="block min-w-0 truncate text-muted">{label}</span>
                      </>
                    ) : (
                      <>
                        <FileIcon />
                        <Link href={reportHref(r.key)} className="block min-w-0 truncate hover:underline" title={`Open the report for ${label}`}>
                          {label}
                        </Link>
                        <PageOpenLink url={pageUrl(siteDomain, r.key)} label={label} />
                      </>
                    )}
                  </div>
                </div>
              </td>
              <td className="tabular text-right font-medium">{formatCount(r.count)}</td>
              <td className="tabular text-right text-muted">{formatRate(total > 0 ? r.count / total : null)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
