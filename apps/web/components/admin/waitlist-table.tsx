import type { WaitlistView } from "@/lib/admin/waitlist";
import { formatShortDateTime } from "@/lib/format";
import { Avatar } from "../avatar";
import { EmptyState } from "../card";
import { InboxIcon, LinkIcon } from "../icons";
import { StatusPill } from "../settings/settings-ui";
import { ZoneTag } from "../viewer-clock";

/** Everyone on the waitlist, newest first, and whether they have made an account since. */
export function WaitlistTable({
  rows,
  timeZone,
  searching,
}: {
  rows: WaitlistView[];
  timeZone: string;
  searching: boolean;
}) {
  if (rows.length === 0)
    return (
      <div className="card">
        <EmptyState
          icon={<InboxIcon />}
          title={searching ? "No one matches" : "The waitlist is empty"}
        >
          {searching
            ? "Try another email or page."
            : "People who join the waitlist show here."}
        </EmptyState>
      </div>
    );
  return (
    <>
      <div className="tray sm:hidden">
        <ul className="tray-body divide-y divide-[var(--border)]">
          {rows.map((r) => (
            <li
              key={r.email}
              className="flex items-center gap-3 bg-surface-1 p-4"
            >
              <Avatar seed={r.email} size={32} />
              <div className="min-w-0 flex-1">
                <a
                  href={`mailto:${r.email}`}
                  className="block truncate font-medium"
                >
                  {r.email}
                </a>
                <p className="truncate text-xs text-muted">
                  {r.source === "/" ? "Home page" : r.source} ·{" "}
                  {formatShortDateTime(r.joinedAt, timeZone)}
                </p>
              </div>
              {r.signedUpAt ? (
                <StatusPill tone="good">Account</StatusPill>
              ) : (
                <StatusPill tone="off">Not yet</StatusPill>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="tray overflow-x-auto max-sm:hidden">
        <table className="dtable min-w-[640px]">
          <thead>
            <tr>
              <th className="text-left">Email</th>
              <th className="text-left">Joined from</th>
              <th className="text-left">Account</th>
              <th className="text-right">
                Joined
                <ZoneTag />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.email}>
                <td className="max-w-72">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar seed={r.email} size={32} />
                    <a
                      href={`mailto:${r.email}`}
                      className="truncate font-medium hover:underline"
                    >
                      {r.email}
                    </a>
                  </span>
                </td>
                <td className="max-w-52">
                  <span className="inline-flex max-w-full items-center gap-1.5 text-muted">
                    <LinkIcon
                      width={13}
                      height={13}
                      className="shrink-0"
                      aria-hidden
                    />
                    <span className="truncate">
                      {r.source === "/" ? "Home page" : r.source}
                    </span>
                  </span>
                </td>
                <td>
                  {r.signedUpAt ? (
                    <StatusPill tone="good">Made an account</StatusPill>
                  ) : (
                    <StatusPill tone="off">Not yet</StatusPill>
                  )}
                </td>
                <td className="whitespace-nowrap text-right text-muted">
                  {formatShortDateTime(r.joinedAt, timeZone)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
