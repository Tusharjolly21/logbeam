import type { JobRow, JobState } from "@/lib/admin/health";
import { formatShortDateTime } from "@/lib/format";
import { StatusPill, type StatusTone } from "../settings/settings-ui";

const LOOK: Record<JobState, { tone: StatusTone; label: string }> = {
  good: { tone: "good", label: "Working" },
  sent: { tone: "good", label: "Sent" },
  late: { tone: "bad", label: "Late" },
  failing: { tone: "bad", label: "Failing" },
  quiet: { tone: "off", label: "Nothing yet" },
};

/** Each background job, how often it runs, and the newest thing it did. */
export function JobList({ rows, timeZone }: { rows: JobRow[]; timeZone: string }) {
  return (
    <ul className="mt-3 divide-y divide-[var(--border)]">
      {rows.map((j) => (
        <li key={j.key} className="flex min-w-0 items-center gap-3 py-2.5 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{j.label}</span>
            <span className="block text-xs text-muted">
              {j.every} · {j.note}
            </span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <StatusPill tone={LOOK[j.state].tone}>{LOOK[j.state].label}</StatusPill>
            <span className="text-xs text-muted">{j.lastAt ? formatShortDateTime(j.lastAt.toISOString(), timeZone) : "–"}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
