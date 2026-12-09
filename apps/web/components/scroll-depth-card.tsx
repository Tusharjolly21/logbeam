import { pageLabel } from "@/lib/journeys/page-label";
import { formatCount, formatRate } from "@/lib/format";
import { averageDepth, DEEP_SCROLL, type ScrollReport } from "@/lib/stats/scroll";
import { Card } from "./card";
import { ArrowDownIcon, FileIcon } from "./icons";

/**
 * How far down each page visitors scroll, from the scroll add-on: the average depth as a bar across
 * the row, and the share of page views that reached 75%. Only shown once the add-on sends data.
 */
export function ScrollDepthCard({ report }: { report: ScrollReport }) {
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
            <th className="w-24 pb-2 text-right font-medium" title="How far down the page people got, on average">Scrolled</th>
            <th className="w-24 pb-2 text-right font-medium" title={`Page views that scrolled at least ${DEEP_SCROLL}% of the way down`}>
              Read most
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => {
            const depth = averageDepth(r) ?? 0;
            return (
              <tr key={r.key} title={`${formatCount(r.views)} page views measured`}>
                <td className="relative max-w-0 py-1 pr-3">
                  <div aria-hidden className="absolute inset-y-1 left-0 rounded-lg" style={{ width: `${Math.max(2, depth)}%`, background: "var(--bar-fill)" }} />
                  <span className="relative block truncate px-2.5 py-1.5" title={r.key}>{pageLabel(r.key)}</span>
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
