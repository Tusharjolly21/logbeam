import Link from "next/link";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, formatShortDateTime } from "@/lib/format";
import { visitorWho, type KnownPerson } from "@/lib/journeys/who";
import type { VisitorRow } from "@/lib/journeys/types";
import { EmptyState } from "./card";
import { PersonIcon } from "./icons";
import { SourceMark } from "./source-mark";
import { TechMarks } from "./tech-marks";
import { VisitorAvatar } from "./visitor-avatar";
import { ZoneTag } from "./viewer-clock";

/** Visitors of the period, most recently active first. Each row opens that visitor's journey. */
export function VisitorsTable({
  rows,
  basePath,
  query,
  timeZone = "UTC",
  goalName,
  people = {},
}: {
  rows: VisitorRow[];
  /** Signed-in people behind some of the visitors, by visitor id: shown by their real name. */
  people?: Record<string, KnownPerson>;
  basePath: string;
  query: string;
  timeZone?: string;
  /** The goal the list is filtered by, for the empty state. */
  goalName?: string;
}) {
  if (rows.length === 0)
    return goalName ? (
      <EmptyState icon={<PersonIcon />} title={`No one completed ${goalName} in this period`}>
        Try a longer date range, or pick another goal.
      </EmptyState>
    ) : (
      <EmptyState icon={<PersonIcon />} title="No visitors in this period">
        Try a longer date range, or check that the tracking script is installed.
      </EmptyState>
    );
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[640px]">
        <thead>
          <tr>
            <th className="text-left">Visitor</th>
            <th className="text-left">Came from · landed on</th>
            <th className="text-left">Using</th>
            <th className="w-16 text-right">Views</th>
            <th className="w-16 text-right">Events</th>
            <th className="text-right">
              Last seen
              <ZoneTag />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const who = visitorWho(r.visitorId, people[r.visitorId]);
            const flag = countryFlag(r.country);
            return (
              <tr key={r.visitorId}>
                <td>
                  <Link
                    href={`${basePath}/${encodeURIComponent(r.visitorId)}${query}`}
                    className="flex items-center gap-2.5 rounded-lg hover:underline"
                  >
                    <VisitorAvatar label={who.avatarSeed} />
                    <span className="whitespace-nowrap font-medium">{who.name}</span>
                    {who.person && <span className="chip !py-0 text-[0.7rem]">Signed in</span>}
                  </Link>
                </td>
                <td
                  className="max-w-64 truncate"
                  title={`${r.entryReferrer || "Direct"} · ${r.entryPath || "(no page view)"}`}
                >
                  <span className="inline-flex max-w-full items-center gap-2 align-middle">
                    <SourceMark referrer={r.entryReferrer} />
                    <span className="truncate">
                      <span className="text-muted">
                        {r.entryReferrer || "Direct"}
                      </span>{" "}
                      · {r.entryPath || "–"}
                    </span>
                  </span>
                </td>
                <td className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 align-middle">
                    <TechMarks browser={r.browser} os={r.os} device={r.device} />
                    {r.country && (
                      <span title={countryName(r.country)}>
                        {flag || r.country}
                      </span>
                    )}
                  </span>
                </td>
                <td className="tabular text-right">
                  {formatCount(r.pageviews)}
                </td>
                <td className="tabular text-right text-muted">
                  {formatCount(r.events)}
                </td>
                <td className="text-right text-muted">
                  {formatShortDateTime(r.lastSeen, timeZone)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
