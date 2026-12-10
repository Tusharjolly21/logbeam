import Link from "next/link";
import { countryFlag, countryName } from "@/lib/dashboard/labels";
import { formatCount, formatShortDateTime, formatSpan } from "@/lib/format";
import { visitorWho, type KnownPerson } from "@/lib/journeys/who";
import type { SessionRow } from "@/lib/stats/types";
import { EmptyState } from "./card";
import { ClockIcon } from "./icons";
import { SourceMark } from "./source-mark";
import { TechMarks } from "./tech-marks";
import { VisitorAvatar } from "./visitor-avatar";
import { ZoneTag } from "./viewer-clock";

/** Sessions of the period, newest first. A row opens that session's timeline in the drawer. `timeZone` is the viewer's clock. */
export function SessionsTable({ rows, href, timeZone = "UTC", people = {} }: { rows: SessionRow[]; href: (row: SessionRow) => string; timeZone?: string; people?: Record<string, KnownPerson> }) {
  if (rows.length === 0)
    return (
      <EmptyState icon={<ClockIcon />} title="No sessions in this period">
        Try a longer date range, or check that the tracking script is installed.
      </EmptyState>
    );
  return (
    <div className="tray mt-4 overflow-x-auto">
      <table className="dtable min-w-[760px]">
        <thead>
          <tr>
            <th className="whitespace-nowrap text-left">
              Started
              <ZoneTag />
            </th>
            <th className="text-left">Visitor</th>
            <th className="text-left">Came from · landed on</th>
            <th className="text-left">Using</th>
            <th className="w-16 text-right">Views</th>
            <th className="w-16 text-right">Events</th>
            <th className="w-24 text-right">Duration</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const who = visitorWho(r.visitorId, people[r.visitorId]);
            const flag = countryFlag(r.country);
            const campaign = [r.utmSource, r.utmMedium, r.utmCampaign].filter(Boolean).join(" / ");
            return (
              <tr key={`${r.visitorId}|${r.start}`}>
                <td className="whitespace-nowrap">
                  <Link href={href(r)} scroll={false} className="font-medium hover:underline">
                    {formatShortDateTime(r.start, timeZone)}
                  </Link>
                </td>
                <td>
                  <span className="flex items-center gap-2">
                    <VisitorAvatar label={who.avatarSeed} />
                    <span className="truncate">{who.name}</span>
                  </span>
                </td>
                <td className="max-w-52 truncate" title={`${r.source || "Direct"} · ${r.entryPath || "(no page view)"}${campaign ? ` · ${campaign}` : ""}`}>
                  <span className="inline-flex max-w-full items-center gap-2 align-middle">
                    <SourceMark referrer={r.source} />
                    <span className="truncate">
                      <span className="text-muted">{r.source || "Direct"}</span> · {r.entryPath || "–"}
                    </span>
                  </span>
                </td>
                <td className="whitespace-nowrap">
                  <span className="inline-flex items-center gap-2 align-middle">
                    <TechMarks browser={r.browser} os={r.os} device={r.device} />
                    {r.country && <span title={countryName(r.country)}>{flag || r.country}</span>}
                  </span>
                </td>
                <td className="tabular text-right">{formatCount(r.pageviews)}</td>
                <td className="tabular text-right text-muted">{formatCount(r.events)}</td>
                <td className="tabular text-right text-muted">{formatSpan(r.durationSeconds)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
