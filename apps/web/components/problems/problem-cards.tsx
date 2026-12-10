import type { ReactNode } from "react";
import { pageLabel } from "@/lib/journeys/page-label";
import { pageUrl } from "@/lib/dashboard/page-url";
import { dimensionLabel } from "@/lib/dashboard/labels";
import { lastSeenDay } from "@/lib/dashboard/last-seen";
import { formatCount, formatRate } from "@/lib/format";
import { leftRate, type ProblemsReport } from "@/lib/stats/problems";
import { formLabel, targetLabel } from "@/lib/problems/labels";
import { BarTrack } from "../bar-track";
import { Card, EmptyState } from "../card";
import { dimensionMark } from "../dimension-mark";
import { PageOpenLink } from "../page-open-link";
import { BrokenLinkIcon, CheckIcon, FileIcon, FormIcon, RageClickIcon } from "../icons";

/** A page path with the "open it on the site" link, faint until the row is hovered. */
function PagePath({ path, siteDomain, muted = false }: { path: string; siteDomain: string; muted?: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-1.5 ${muted ? "text-xs text-muted" : ""}`}>
      <span className="truncate" title={path}>
        {pageLabel(path)}
      </span>
      <PageOpenLink url={pageUrl(siteDomain, path || "/")} label={pageLabel(path)} />
    </span>
  );
}

/** Nothing of this kind in the period: good news, said plainly. */
function AllClear({ title, children }: { title: string; children: ReactNode }) {
  return (
    <EmptyState icon={<CheckIcon />} title={title}>
      {children}
    </EmptyState>
  );
}

/** Where visitors came from to a broken page: another site by its logo and name, a page of this site by its path. */
function Source({ from, hits, remote }: { from: string; hits: number; remote: boolean }) {
  const internal = from.startsWith("/");
  const label = internal ? pageLabel(from) : from === "" ? "Direct / unknown" : (dimensionLabel("source", from) ?? from);
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-[var(--surface-2)] py-0.5 pl-1.5 pr-2 text-xs" title={internal ? `A link on ${from}` : from || "No referrer"}>
      <span className="flex shrink-0 [&_svg]:size-[13px] [&>*]:!size-4">{internal ? <FileIcon className="text-muted" /> : dimensionMark("source", from, { remote })}</span>
      <span className="truncate">{label}</span>
      <span className="tabular text-muted">{formatCount(hits)}</span>
    </span>
  );
}

export function BrokenPagesCard({ report, siteDomain, timeZone, remote }: { report: ProblemsReport["notFound"]; siteDomain: string; timeZone: string; remote: boolean }) {
  const top = report.pages[0]?.hits ?? 0;
  return (
    <Card title="Broken pages" icon={<BrokenLinkIcon />} hint="Pages visitors opened that were not found, and where they came from. Fix the link, or redirect the old address to the right page.">
      {report.pages.length === 0 ? (
        <AllClear title="No broken pages in this period">Every page visitors opened was there.</AllClear>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2 font-medium">Page</th>
              <th className="hidden pb-2 pl-3 font-medium md:table-cell">Came from</th>
              <th className="w-20 pb-2 text-right font-medium" title="Times a visitor landed on it">Visits</th>
              <th className="hidden w-24 pb-2 text-right font-medium sm:table-cell">Last</th>
            </tr>
          </thead>
          <tbody>
            {report.pages.map((p) => (
              <tr key={p.path} className="group border-t border-line align-middle">
                <td className="max-w-0 py-1.5 pr-3">
                  <div className="relative px-2.5 py-1.5">
                    <BarTrack percent={top ? (p.hits / top) * 100 : 0} />
                    <span className="relative block">
                      <PagePath path={p.path} siteDomain={siteDomain} />
                    </span>
                  </div>
                  {/* On phones the sources sit under the page, since who links to it is the point. */}
                  <div className="mt-1.5 flex flex-wrap gap-1.5 pb-1 md:hidden">
                    {p.sources.map((s) => (
                      <Source key={s.from} from={s.from} hits={s.hits} remote={remote} />
                    ))}
                  </div>
                </td>
                <td className="hidden max-w-0 py-1.5 pl-3 md:table-cell">
                  <div className="flex flex-wrap gap-1.5">
                    {p.sources.map((s) => (
                      <Source key={s.from} from={s.from} hits={s.hits} remote={remote} />
                    ))}
                  </div>
                </td>
                <td className="tabular text-right font-medium">{formatCount(p.hits)}</td>
                <td className="tabular hidden text-right text-muted sm:table-cell">{lastSeenDay(new Date(p.last), timeZone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function RageClicksCard({ report, siteDomain }: { report: ProblemsReport["rage"]; siteDomain: string }) {
  const top = report.spots[0]?.bursts ?? 0;
  return (
    <Card title="Rage clicks" icon={<RageClickIcon />} hint="Spots people clicked 3 or more times in a row. Often a slow button, or something that looks clickable but isn't.">
      {report.spots.length === 0 ? (
        <AllClear title="No rage clicks in this period">Nobody clicked the same spot again and again.</AllClear>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2 font-medium">What they clicked</th>
              <th className="w-16 pb-2 text-right font-medium" title="Bursts of quick clicks">Times</th>
              <th className="hidden w-20 pb-2 text-right font-medium sm:table-cell">Visitors</th>
            </tr>
          </thead>
          <tbody>
            {report.spots.map((s) => {
              const { name, kind } = targetLabel(s.target);
              return (
                <tr key={`${s.path}\u0000${s.target}`} className="group border-t border-line" title={`${formatCount(s.clicks)} clicks in ${formatCount(s.bursts)} bursts`}>
                  <td className="max-w-0 py-1.5 pr-3">
                    <div className="relative px-2.5 py-1.5">
                      <BarTrack percent={top ? (s.bursts / top) * 100 : 0} />
                      <span className="relative block min-w-0">
                        <span className="flex min-w-0 items-baseline gap-2" title={s.target}>
                          <span className="truncate">{name}</span>
                          {name !== kind && <span className="shrink-0 text-xs text-muted">{kind}</span>}
                        </span>
                        <PagePath path={s.path} siteDomain={siteDomain} muted />
                      </span>
                    </div>
                  </td>
                  <td className="tabular text-right font-medium">{formatCount(s.bursts)}</td>
                  <td className="tabular hidden text-right text-muted sm:table-cell">{formatCount(s.visitors)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function FormsCard({ report, siteDomain }: { report: ProblemsReport["forms"]; siteDomain: string }) {
  return (
    <Card title="Forms people leave" icon={<FormIcon />} hint="Forms people started filling in, and how many left without sending. What they typed is never recorded.">
      {report.forms.length === 0 ? (
        <AllClear title="No forms filled in this period">Nobody started filling in a form.</AllClear>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="pb-2 font-medium">Form</th>
              <th className="w-20 pb-2 text-right font-medium" title="Visitors who started filling it in">Started</th>
              <th className="w-16 pb-2 text-right font-medium" title="Share of them who left without sending it">Left</th>
            </tr>
          </thead>
          <tbody>
            {report.forms.map((f) => {
              const rate = leftRate(f);
              return (
                <tr key={`${f.path}\u0000${f.form}`} className="group border-t border-line" title={`${formatCount(f.left)} of ${formatCount(f.started)} left without sending`}>
                  <td className="max-w-0 py-1.5 pr-3">
                    <div className="relative px-2.5 py-1.5">
                      <BarTrack percent={(rate ?? 0) * 100} />
                      <span className="relative block min-w-0">
                        <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
                          <span className="truncate" title={f.form}>
                            {formLabel(f.form)}
                          </span>
                          {f.stoppedAt && (
                            <span className="truncate text-xs text-muted" title={`${formatCount(f.stoppedAt.count)} of those who left stopped at this field`}>
                              most stop at <span className="text-ink">{f.stoppedAt.field}</span>
                            </span>
                          )}
                        </span>
                        <PagePath path={f.path} siteDomain={siteDomain} muted />
                      </span>
                    </div>
                  </td>
                  <td className="tabular text-right text-muted">{formatCount(f.started)}</td>
                  <td className="tabular text-right font-medium">{formatRate(rate)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
