import { signalLabel } from "@/lib/admin/health";
import type { SignalRecord } from "@/lib/admin/types";
import { formatShortDateTime } from "@/lib/format";
import { SiteIcon } from "../site-icon";

/** What the collector turned away or noticed, per site, newest first. */
export function SignalList({ rows, timeZone, remote, limit = 8 }: { rows: SignalRecord[]; timeZone: string; remote: boolean; limit?: number }) {
  if (rows.length === 0) return <p className="mt-4 text-sm text-muted">Nothing turned away in the last 7 days.</p>;
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {rows.slice(0, limit).map((s) => (
        <li key={`${s.siteId}:${s.signal}`} className="flex min-w-0 items-start gap-3 py-2.5 text-sm">
          <SiteIcon domain={s.domain} size={28} remote={remote} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{s.domain}</span>
            <span className="line-clamp-2 break-words text-xs text-muted" title={signalLabel(s.signal, s.detail)}>
              {signalLabel(s.signal, s.detail)}
            </span>
          </span>
          <span className="shrink-0 text-right">
            <span className="tabular block text-xs font-medium">{s.seen.toLocaleString("en")}×</span>
            <span className="block text-xs text-muted">{formatShortDateTime(s.lastSeenAt.toISOString(), timeZone)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
