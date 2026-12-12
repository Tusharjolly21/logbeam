import type { Role } from "@logbeam/auth";
import Link from "next/link";
import { logout, switchWorkspace } from "@/app/login/actions";
import { AssistantIcon, BellIcon, CardIcon, CheckIcon, LogoutIcon, MoreIcon, PeopleIcon, PersonIcon } from "./icons";
import { Menu } from "./menu";
import { PersonAvatar, WorkspaceTile } from "./team/avatars";
import { ROLE_LABEL } from "@/lib/teams-core";

const row = "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors";
const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-0";

export interface MenuWorkspace {
  id: string;
  name: string;
  role: Role;
}

/**
 * Account menu: your avatar, the workspaces to switch between
 * (when there is more than one), then account, members, billing, AI access, notifications and log out.
 */
export function UserMenu({
  email,
  userId,
  name,
  workspaces = [],
  currentWorkspaceId,
  variant = "avatar",
}: {
  email: string;
  /** Picks their avatar; the email does when absent. */ userId?: string;
  name?: string | null;
  workspaces?: MenuWorkspace[];
  currentWorkspaceId?: string;
  /** avatar: a round avatar that opens down (top bars). row: avatar, name and email across the sidebar's foot, opening up (as wide as the sidebar sheet below lg, so it never spills past it). */
  variant?: "avatar" | "row";
}) {
  const who = name || email;
  const workspace = workspaces.find((w) => w.id === currentWorkspaceId);
  return (
    <Menu
      label="Account menu"
      summaryClassName={
        variant === "row"
          ? "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-[var(--nav-hover)] group-open:bg-[var(--nav-hover)]"
          : "flex rounded-full transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      }
      summary={
        variant === "row" ? (
          <>
            <PersonAvatar label={who} seed={userId ?? email} size={30} />
            <span className="min-w-0 flex-1 text-left leading-tight">
              <span className="block truncate text-[0.8125rem] font-medium">{name || email}</span>
              <span className="block truncate text-xs text-muted">{workspace?.name ?? email}</span>
            </span>
            <MoreIcon className="shrink-0 text-muted" aria-hidden />
          </>
        ) : (
          <PersonAvatar label={who} seed={userId ?? email} size={36} ring="ring-2 ring-surface-1" />
        )
      }
      panelClassName={`${variant === "row" ? "bottom-full inset-x-0 mb-2 lg:right-auto lg:w-72" : "right-0 mt-2 w-72"} card p-1.5 !shadow-[var(--shadow-pop)]`}
    >
      <div className="flex items-center gap-3 px-3 pb-3 pt-2.5">
        <PersonAvatar label={who} seed={userId ?? email} size={40} />
        <div className="min-w-0">
          {name && <p className="truncate text-sm font-semibold">{name}</p>}
          <p className={`truncate ${name ? "text-xs text-muted" : "text-sm font-medium"}`} title={email}>
            {email}
          </p>
        </div>
      </div>
      {workspaces.length > 1 && (
        <div className="border-t border-line py-1.5">
          <p className="px-3 pb-1 pt-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.06em] text-muted">Workspaces</p>
          {workspaces.map((w) => {
            const current = w.id === currentWorkspaceId;
            const body = (
              <>
                <WorkspaceTile name={w.name} id={w.id} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{w.name}</span>
                  <span className="block text-xs text-muted">{ROLE_LABEL[w.role]}</span>
                </span>
                {current && <CheckIcon className="text-accent" />}
              </>
            );
            return current ? (
              <div key={w.id} className={`${row} bg-surface-0`} aria-current="true">
                {body}
              </div>
            ) : (
              <form key={w.id} action={switchWorkspace}>
                <input type="hidden" name="workspaceId" value={w.id} />
                <button type="submit" className={`${row} hover:bg-surface-0`} aria-label={`Switch to ${w.name}`}>
                  {body}
                </button>
              </form>
            );
          })}
        </div>
      )}
      <div className="border-t border-line pt-1.5">
        <Link href="/settings/account" className={item}>
          <PersonIcon className="text-muted" /> Account
        </Link>
        <Link href="/settings/members" className={item}>
          <PeopleIcon className="text-muted" /> Members
        </Link>
        <Link href="/billing" className={item}>
          <CardIcon className="text-muted" /> Billing
        </Link>
        <Link href="/settings/ai-access" className={item}>
          <AssistantIcon className="text-muted" /> AI access
        </Link>
        <Link href="/settings/notifications" className={item}>
          <BellIcon className="text-muted" /> Notifications
        </Link>
      </div>
      <form action={logout} className="mt-1.5 border-t border-line pt-1.5">
        <button type="submit" className={item}>
          <LogoutIcon className="text-muted" /> Log out
        </button>
      </form>
    </Menu>
  );
}
