import Link from "next/link";
import { logout } from "@/app/login/actions";
import { CardIcon, KeyIcon, LogoutIcon } from "./icons";
import { Menu } from "./menu";

const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-surface-0";

/** Account menu: avatar with the first letter of the email, then billing, AI access and log out. */
export function UserMenu({ email }: { email: string }) {
  return (
    <Menu
      label="Account menu"
      summaryClassName="flex size-9 items-center justify-center rounded-full bg-[image:var(--beam)] text-sm font-semibold text-white shadow-sm ring-2 ring-surface-1 transition hover:brightness-110"
      summary={<span aria-hidden>{(email[0] ?? "?").toUpperCase()}</span>}
      panelClassName="right-0 mt-2 w-64 card p-1.5 !shadow-[var(--shadow-pop)]"
    >
      <div className="border-b border-line px-3 pb-2.5 pt-2">
        <p className="text-xs text-muted">Signed in as</p>
        <p className="truncate text-sm font-medium" title={email}>
          {email}
        </p>
      </div>
      <div className="pt-1.5">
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
