import type { AccountView } from "@/lib/admin/accounts";
import { formatCount, formatShortDateTime } from "@/lib/format";
import { Avatar } from "../avatar";
import { EmptyState } from "../card";
import { PeopleIcon } from "../icons";
import { ZoneTag } from "../viewer-clock";
import { PlanPill } from "./plan-pill";
import { SiteStack } from "./site-stack";

const ROLE: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  viewer: "Viewer",
};

/** How much of the plan's month this account used, as a figure and a thin bar. */
function Usage({ used, limit }: { used: number | null; limit: number | null }) {
  if (used === null) return <span className="text-muted">–</span>;
  const share = limit ? Math.min(100, (used / limit) * 100) : 0;
  return (
    <span className="ml-auto flex w-24 flex-col items-end gap-1">
      <span className="tabular whitespace-nowrap">
        {formatCount(used)}
        {limit ? (
          <span className="text-muted"> / {formatCount(limit)}</span>
        ) : null}
      </span>
      {limit ? (
        <span
          className="h-1 w-full overflow-hidden rounded-full bg-[var(--bar-track)]"
          aria-hidden
        >
          <span
            className={`block h-full rounded-full ${share >= 100 ? "bg-critical" : share >= 80 ? "bg-warning" : "bg-[var(--bar-fill)]"}`}
            style={{ width: `${Math.max(share, used > 0 ? 3 : 0)}%` }}
          />
        </span>
      ) : null}
    </span>
  );
}

/** Every account, newest first: who, their workspace and sites, their plan, this month's events, when they joined. */
export function AccountsTable({
  rows,
  timeZone,
  remoteIcons,
  searching,
}: {
  rows: AccountView[];
  timeZone: string;
  remoteIcons: boolean;
  searching: boolean;
}) {
  if (rows.length === 0)
    return (
      <div className="card">
        <EmptyState
          icon={<PeopleIcon />}
          title={searching ? "No account matches" : "No accounts yet"}
        >
          {searching
            ? "Try another name, email, workspace or site, or show all accounts."
            : "People who sign up at logbeam.io show here."}
        </EmptyState>
      </div>
    );
  return (
    <>
      <AccountCards rows={rows} timeZone={timeZone} remoteIcons={remoteIcons} />
      <div className="tray overflow-x-auto max-sm:hidden">
        <table className="dtable min-w-[920px]">
          <thead>
            <tr>
              <th className="text-left">Person</th>
              <th className="text-left">Workspace and sites</th>
              <th className="text-left">Plan</th>
              <th className="text-right">Events this month</th>
              <th className="text-right">
                Joined
                <ZoneTag />
              </th>
              <th className="text-right">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="max-w-72">
                  <span className="flex min-w-0 items-center gap-3">
                    <Avatar seed={r.id} size={32} />
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium">
                          {r.name ?? r.email.split("@")[0]}
                        </span>
                        {!r.confirmed && (
                          <span
                            className="chip shrink-0 !py-0 text-[0.7rem]"
                            title="They have not clicked the link in the confirmation email yet"
                          >
                            Not confirmed
                          </span>
                        )}
                      </span>
                      <a
                        href={`mailto:${r.email}`}
                        className="block truncate text-xs text-muted hover:text-ink hover:underline"
                      >
                        {r.email}
                      </a>
                    </span>
                  </span>
                </td>
                <td className="max-w-64">
                  <span
                    className="block truncate font-medium"
                    title={r.workspaceName ?? undefined}
                  >
                    {r.workspaceName ?? "No workspace"}
                    {r.role && r.role !== "owner" && (
                      <span className="font-normal text-muted">
                        {" "}
                        · {ROLE[r.role] ?? r.role}
                      </span>
                    )}
                    {r.workspaceCount > 1 && (
                      <span className="font-normal text-muted">
                        {" "}
                        · +{r.workspaceCount - 1} more
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-xs">
                    <SiteStack
                      domains={r.siteDomains}
                      total={r.siteCount}
                      remote={remoteIcons}
                    />
                  </span>
                </td>
                <td>
                  <PlanPill plan={r.plan} />
                </td>
                <td className="text-right">
                  <Usage used={r.eventsThisMonth} limit={r.eventsLimit} />
                </td>
                <td className="whitespace-nowrap text-right text-muted">
                  {formatShortDateTime(r.joinedAt, timeZone)}
                </td>
                <td className="whitespace-nowrap text-right text-muted">
                  {r.lastSignInAt ? (
                    formatShortDateTime(r.lastSignInAt, timeZone)
                  ) : (
                    <span title="No open sign-in: they signed out, or it expired">
                      Signed out
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** On a phone each account is a card: who and their plan on top, workspace and sites, then usage and dates. */
function AccountCards({
  rows,
  timeZone,
  remoteIcons,
}: {
  rows: AccountView[];
  timeZone: string;
  remoteIcons: boolean;
}) {
  return (
    <div className="tray sm:hidden">
      <ul className="tray-body divide-y divide-[var(--border)]">
        {rows.map((r) => (
          <li key={r.id} className="space-y-3 bg-surface-1 p-4">
            <div className="flex items-start gap-3">
              <Avatar seed={r.id} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {r.name ?? r.email.split("@")[0]}
                </p>
                <a
                  href={`mailto:${r.email}`}
                  className="block truncate text-xs text-muted"
                >
                  {r.email}
                </a>
              </div>
              <PlanPill plan={r.plan} align="end" />
            </div>
            <div className="flex min-w-0 items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium">
                {r.workspaceName ?? "No workspace"}
              </span>
              <span className="min-w-0 shrink text-xs">
                <SiteStack
                  domains={r.siteDomains}
                  total={r.siteCount}
                  remote={remoteIcons}
                />
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted">
              <span>
                Joined {formatShortDateTime(r.joinedAt, timeZone)}
                {!r.confirmed && (
                  <span className="text-warning"> · email not confirmed</span>
                )}
              </span>
              {r.eventsThisMonth !== null && (
                <span className="tabular">
                  {formatCount(r.eventsThisMonth)}
                  {r.eventsLimit ? ` / ${formatCount(r.eventsLimit)}` : ""}{" "}
                  events
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
