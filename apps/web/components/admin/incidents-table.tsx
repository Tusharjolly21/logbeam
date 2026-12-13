import type { IncidentView } from "@/lib/admin/health";
import { formatShortDateTime } from "@/lib/format";
import { CheckIcon } from "../icons";
import { StatusPill } from "../settings/settings-ui";
import { SiteIcon } from "../site-icon";
import { ZoneTag } from "../viewer-clock";

const when = (d: Date | null, timeZone: string) => (d ? formatShortDateTime(d.toISOString(), timeZone) : "–");

function Emailed({ at }: { at: Date | null }) {
  return at ? <StatusPill tone="good">Owner emailed</StatusPill> : <StatusPill tone="waiting">Not emailed yet</StatusPill>;
}

function Owner({ v }: { v: IncidentView }) {
  const o = v.record.owner;
  return o ? (
    <a href={`mailto:${o.email}`} className="hover:text-ink hover:underline">
      {o.email}
    </a>
  ) : (
    <>{v.record.workspaceName}</>
  );
}

/** Sites with a problem right now: what is wrong, since when, and whether the owner heard. Cards on phones. */
export function IncidentsTable({ rows, timeZone, remote }: { rows: IncidentView[]; timeZone: string; remote: boolean }) {
  if (rows.length === 0)
    return (
      <div className="card flex items-center gap-3 px-5 py-5 text-sm">
        <span className="flex size-8 items-center justify-center rounded-full border border-good/25 bg-good/10 text-good" aria-hidden>
          <CheckIcon width={15} height={15} />
        </span>
        <span>
          <span className="font-medium">Every site is counting.</span> <span className="text-muted">No site has stopped or is turning visits away.</span>
        </span>
      </div>
    );
  return (
    <>
      <div className="tray sm:hidden">
        <ul className="tray-body divide-y divide-[var(--border)]">
          {rows.map((v) => (
            <li key={v.record.siteId} className="flex items-start gap-3 bg-surface-1 p-4">
              <SiteIcon domain={v.record.domain} size={32} remote={remote} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="truncate font-medium">{v.record.domain}</p>
                <p className="truncate text-xs text-muted">
                  <Owner v={v} />
                </p>
                <p className="text-sm">
                  <span className="font-medium text-critical">{v.title}</span>
                  <span className="text-muted"> · since {when(v.record.startedAt, timeZone)}</span>
                </p>
                <p className="text-xs text-muted">{v.detail}</p>
                <Emailed at={v.record.notifiedAt} />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="tray overflow-x-auto max-sm:hidden">
        <table className="dtable min-w-[860px]">
          <thead>
            <tr>
              <th className="text-left">Site</th>
              <th className="text-left">Problem</th>
              <th className="text-right">
                Since
                <ZoneTag />
              </th>
              <th className="text-right">Last visit</th>
              <th className="text-right">Owner told</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.record.siteId}>
                <td className="max-w-64">
                  <span className="flex min-w-0 items-center gap-3">
                    <SiteIcon domain={v.record.domain} size={28} remote={remote} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{v.record.domain}</span>
                      <span className="block truncate text-xs text-muted">
                        <Owner v={v} />
                      </span>
                    </span>
                  </span>
                </td>
                <td className="max-w-80">
                  <span className="block truncate font-medium text-critical">{v.title}</span>
                  <span className="block truncate text-xs text-muted" title={v.detail}>
                    {v.detail}
                  </span>
                </td>
                <td className="whitespace-nowrap text-right text-muted">{when(v.record.startedAt, timeZone)}</td>
                <td className="whitespace-nowrap text-right text-muted">{when(v.record.lastEventAt, timeZone)}</td>
                <td className="text-right">
                  <Emailed at={v.record.notifiedAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Problems fixed in the last days: the site, what it was, and how long it lasted. */
export function FixedList({ rows, timeZone, remote }: { rows: IncidentView[]; timeZone: string; remote: boolean }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">Nothing was fixed in the last 7 days.</p>;
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {rows.map((v) => (
        <li key={v.record.siteId} className="flex min-w-0 items-center gap-3 py-2.5 text-sm">
          <SiteIcon domain={v.record.domain} size={28} remote={remote} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{v.record.domain}</span>
            <span className="line-clamp-2 break-words text-xs text-muted">{v.title} · {v.detail}</span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted">Fixed {when(v.record.resolvedAt, timeZone)}</span>
        </li>
      ))}
    </ul>
  );
}
