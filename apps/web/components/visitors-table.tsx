import Link from "next/link";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, formatDateTime } from "@/lib/format";
import { visitorLabel } from "@/lib/journeys/label";
import type { VisitorRow } from "@/lib/journeys/types";
import { VisitorAvatar } from "./visitor-avatar";

/** Visitors of the period, most recently active first. Each row opens that visitor's journey. */
export function VisitorsTable({ rows, basePath, query, timeZone = "UTC" }: { rows: VisitorRow[]; basePath: string; query: string; timeZone?: string }) {
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-muted">No visitors in this period</p>;
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="text-xs text-muted">
            <th className="pb-2 text-left font-medium">Visitor</th>
            <th className="pb-2 text-left font-medium">Came from · landed on</th>
            <th className="pb-2 text-left font-medium">Using</th>
            <th className="w-16 pb-2 text-right font-medium">Views</th>
            <th className="w-16 pb-2 text-right font-medium">Events</th>
            <th className="pb-2 text-right font-medium">Last seen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const label = visitorLabel(r.visitorId);
            const flag = countryFlag(r.country);
            return (
              <tr key={r.visitorId} className="border-t border-line">
                <td className="py-2 pr-3">
                  <Link href={`${basePath}/${encodeURIComponent(r.visitorId)}${query}`} className="flex items-center gap-2 hover:underline">
                    <VisitorAvatar label={label} />
                    <span className="font-medium">{label}</span>
                  </Link>
                </td>
                <td className="max-w-64 truncate py-2 pr-3" title={`${r.entryReferrer || "Direct"} · ${r.entryPath || "(no page view)"}`}>
                  <span className="text-muted">{r.entryReferrer || "Direct"}</span> · {r.entryPath || "–"}
                </td>
                <td className="py-2 pr-3 text-muted">
                  {[r.browser, r.os, r.device].filter(Boolean).join(" · ") || "–"}
                  {r.country && (
                    <span title={countryName(r.country)}>
                      {" "}
                      {flag || r.country}
                    </span>
                  )}
                </td>
                <td className="tabular py-2 text-right">{formatCount(r.pageviews)}</td>
                <td className="tabular py-2 text-right text-muted">{formatCount(r.events)}</td>
                <td className="py-2 text-right text-muted">{formatDateTime(r.lastSeen, timeZone)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
