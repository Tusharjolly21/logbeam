import type { Role } from "@logbeam/auth";
import Link from "next/link";
import { logout, switchWorkspace } from "@/app/login/actions";
import { CardIcon, CheckIcon, KeyIcon, LogoutIcon, PeopleIcon, PersonIcon } from "./icons";
import { Menu } from "./menu";

const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-0";

export interface MenuWorkspace {
  id: string;
  name: string;
  role: Role;
}

/**
 * Account menu: avatar with the first letter of the email, the workspaces to switch between
 * (when there is more than one), then account, members, billing, AI access and log out.
 */
export function UserMenu({ email, workspaces = [], currentWorkspaceId }: { email: string; workspaces?: MenuWorkspace[]; currentWorkspaceId?: string }) {
  return (
    <Menu
      label="Account menu"
      summaryClassName="flex size-9 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white shadow-sm ring-2 ring-surface-1 transition hover:brightness-110"
      summary={<span aria-hidden>{(email[0] ?? "?").toUpperCase()}</span>}
      panelClassName="right-0 mt-2 w-64 card p-1.5 !shadow-[var(--shadow-pop)]"
    >
      <div className="border-b border-line px-3 pb-2.5 pt-2">
        <p className="text-xs text-muted">Signed in as</p>
        <p className="truncate text-sm font-medium" title={email}>
          {email}
        </p>
      </div>
      {workspaces.length > 1 && (
        <div className="border-b border-line py-1.5">
          <p className="px-3 pb-1 pt-1 text-xs text-muted">Workspaces</p>
          {workspaces.map((w) =>
            w.id === currentWorkspaceId ? (
              <p key={w.id} className={`${item} font-medium hover:bg-transparent`} aria-current="true">
                <CheckIcon className="text-accent" /> <span className="truncate">{w.name}</span>
              </p>
            ) : (
              <form key={w.id} action={switchWorkspace}>
                <input type="hidden" name="workspaceId" value={w.id} />
                <button type="submit" className={item}>
                  <span className="size-4" aria-hidden /> <span className="truncate">{w.name}</span>
                </button>
              </form>
            ),
          )}
        </div>
      )}
      <div className="pt-1.5">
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
          <KeyIcon className="text-muted" /> AI access
        </Link>
        <form action={logout}>
          <button type="submit" className={item}>
            <LogoutIcon className="text-muted" /> Log out
          </button>
        </form>
      </div>
    </Menu>
  );
}
