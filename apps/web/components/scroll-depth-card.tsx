import { pageLabel } from "@/lib/journeys/page-label";
import { formatCount, formatRate } from "@/lib/format";
import { pageUrl } from "@/lib/dashboard/page-url";
import { BarTrack } from "./bar-track";
import { PageOpenLink } from "./page-open-link";
import { averageDepth, DEEP_SCROLL, type ScrollReport } from "@/lib/stats/scroll";
import { Card } from "./card";
import { ArrowDownIcon, FileIcon } from "./icons";

/**
 * How far down each page visitors scroll, from the scroll add-on: the average depth as a bar across
 * the row, and the share of page views that reached 75%. Only shown once the add-on sends data.
 */
export function ScrollDepthCard({ report, siteDomain }: { report: ScrollReport; /** Adds an icon after each page that opens it on the site. */ siteDomain?: string }) {
  const avg = averageDepth(report.all);
  return (
    <Card
      title="Scroll depth"
      icon={<ArrowDownIcon />}
      tone="teal"
      hint={`How far down each page people scrolled. On average they got ${avg ?? 0}% of the way down, and ${formatRate(report.all.views ? report.all.deep / report.all.views : null)} of ${formatCount(report.all.views)} page views got at least three quarters down.`}
    >
      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="pb-2 font-medium">
              <span className="inline-flex items-center gap-1.5 [&>svg]:size-[13px]">
                <FileIcon />
                Page
              </span>
            </th>
            <th className="w-[4.5rem] pb-2 text-right font-medium sm:w-24" title="How far down the page people got, on average">Scrolled</th>
            <th className="w-[4.5rem] pb-2 text-right font-medium sm:w-24" title={`Page views that scrolled at least ${DEEP_SCROLL}% of the way down`}>
              Read most
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => {
            const depth = averageDepth(r) ?? 0;
            return (
              <tr key={r.key} className="group" title={`${formatCount(r.views)} page views measured`}>
                <td className="max-w-0 py-1 pr-3">
                  <div className="relative flex items-center gap-2 px-2.5 py-1.5">
                    <BarTrack percent={Math.min(100, Math.max(0, depth))} />
                    <span className="relative block min-w-0 truncate" title={r.key}>{pageLabel(r.key)}</span>
                    {siteDomain && <PageOpenLink url={pageUrl(siteDomain, r.key || "/")} label={pageLabel(r.key)} className="relative" />}
                  </div>
                </td>
                <td className="tabular text-right font-medium">{depth}%</td>
                <td className="tabular text-right text-muted">{formatRate(r.views ? r.deep / r.views : null)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
