import type { BusySite } from "@/lib/admin/usage";
import { formatCount, formatShortDateTime } from "@/lib/format";
import { BarTrack } from "../bar-track";
import { EmptyState } from "../card";
import { GlobeIcon } from "../icons";
import { SiteIcon } from "../site-icon";
import { ZoneTag } from "../viewer-clock";

/** Busiest sites with their owner, events, visitors and last event. Cards on phones, a table from `sm` up. */
export function BusySites({ rows, timeZone, remote }: { rows: BusySite[]; timeZone: string; remote: boolean }) {
  if (rows.length === 0)
    return (
      <div className="card">
        <EmptyState icon={<GlobeIcon />} title="No site has counted anything in the last 30 days" />
      </div>
    );
  const owner = (r: BusySite) => r.site.owner?.email ?? r.site.workspaceName;
  const last = (r: BusySite) => (r.lastEventAt ? formatShortDateTime(r.lastEventAt.toISOString(), timeZone) : "–");
  return (
    <>
      <div className="tray sm:hidden">
        <ul className="tray-body divide-y divide-[var(--border)]">
          {rows.map((r) => (
            <li key={r.site.id} className="group relative flex items-center gap-3 bg-surface-1 p-4">
              <SiteIcon domain={r.site.domain} size={32} remote={remote} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.site.domain}</p>
                <p className="truncate text-xs text-muted">{owner(r)}</p>
              </div>
              <span className="shrink-0 text-right">
                <span className="tabular block font-medium">{formatCount(r.events)}</span>
                <span className="tabular block text-xs text-muted">{formatCount(r.visitors)} visitors</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="tray overflow-x-auto max-sm:hidden">
        <table className="dtable min-w-[760px]">
          <thead>
            <tr>
              <th className="text-left">Site</th>
              <th className="text-left">Owner</th>
              <th className="w-56 text-right">Events</th>
              <th className="text-right">Visitors</th>
              <th className="text-right">
                Last event
                <ZoneTag />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.site.id}>
                <td className="max-w-64">
                  <span className="flex min-w-0 items-center gap-3">
                    <SiteIcon domain={r.site.domain} size={28} remote={remote} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.site.domain}</span>
                      <span className="block truncate text-xs text-muted">{r.site.mode === "product" ? "Product" : "Website"}</span>
                    </span>
                  </span>
                </td>
                <td className="max-w-64 truncate text-muted">
                  {r.site.owner ? (
                    <a href={`mailto:${r.site.owner.email}`} className="hover:text-ink hover:underline">
                      {r.site.owner.email}
                    </a>
                  ) : (
                    r.site.workspaceName
                  )}
                </td>
                <td className="text-right">
                  <span className="group relative ml-auto flex h-7 max-w-52 items-center justify-end px-2.5">
                    <BarTrack percent={r.barPercent} className="rounded-md" animate={false} />
                    <span className="tabular relative font-medium">{r.events.toLocaleString("en")}</span>
                  </span>
                </td>
                <td className="tabular whitespace-nowrap text-right">{r.visitors.toLocaleString("en")}</td>
                <td className="whitespace-nowrap text-right text-muted">{last(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
