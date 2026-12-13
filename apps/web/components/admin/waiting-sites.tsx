import type { SiteRecord } from "@/lib/admin/types";
import { formatShortDateTime } from "@/lib/format";
import { SiteIcon } from "../site-icon";

/** Sites with nothing counted in the window, newest first: who may need a hand setting up. */
export function WaitingSites({
  sites,
  timeZone,
  remote,
  limit = 6,
}: {
  sites: SiteRecord[];
  timeZone: string;
  remote: boolean;
  limit?: number;
}) {
  if (sites.length === 0) return <p className="mt-4 text-sm text-muted">Every site has counted something in the last 30 days.</p>;
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {sites.slice(0, limit).map((s) => (
        <li key={s.id} className="flex min-w-0 items-center gap-3 py-2.5 text-sm">
          <SiteIcon domain={s.domain} size={28} remote={remote} />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{s.domain}</span>
            <span className="block truncate text-xs text-muted">
              {s.owner ? (
                <a href={`mailto:${s.owner.email}`} className="hover:text-ink hover:underline">
                  {s.owner.email}
                </a>
              ) : (
                s.workspaceName
              )}
            </span>
          </span>
          <span className="shrink-0 text-right text-xs text-muted">Added {formatShortDateTime(s.createdAt.toISOString(), timeZone)}</span>
        </li>
      ))}
    </ul>
  );
}
