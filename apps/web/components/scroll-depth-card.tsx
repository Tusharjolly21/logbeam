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
      hint={`How far down the page visitors got. Average ${avg ?? 0}% over ${formatCount(report.all.views)} page views; ${formatRate(report.all.views ? report.all.deep / report.all.views : null)} reached ${DEEP_SCROLL}%.`}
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
            <th className="w-20 pb-2 text-right font-medium">Avg depth</th>
            <th className="w-20 pb-2 text-right font-medium" title={`Page views that reached ${DEEP_SCROLL}% of the page`}>
              To {DEEP_SCROLL}%
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((r) => {
            const depth = averageDepth(r) ?? 0;
            return (
              <tr key={r.key} title={`${formatCount(r.views)} page views measured`}>
                <td className="relative max-w-0 py-1 pr-3">
                  <div aria-hidden className="absolute inset-y-1 left-0 rounded-lg" style={{ width: `${Math.max(2, depth)}%`, background: "color-mix(in srgb, var(--tone-teal) var(--bar-mix), transparent)" }} />
                  <span className="relative block truncate px-2.5 py-1.5 font-mono text-[0.8rem]">{r.key}</span>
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
