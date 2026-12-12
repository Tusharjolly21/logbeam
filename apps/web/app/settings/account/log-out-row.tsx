import { logout } from "@/app/login/actions";
import { LogoutIcon } from "@/components/icons";
import { RowTile, SettingsRow } from "@/components/settings/settings-ui";

/**
 * Log out of this browser, as a row of its own on the Account page, so it is never only behind the account menu.
 * Works with JavaScript off: a plain form posting to the logout action, which ends the session and opens /login.
 */
export function LogOutRow({ email }: { email: string }) {
  return (
    <SettingsRow
      icon={
        <RowTile>
          <LogoutIcon width={16} height={16} />
        </RowTile>
      }
      title="Log out"
      hint={
        <>
          Signed in as <span className="font-medium text-ink">{email}</span> on this browser. Sign back in any time, or with another account.
        </>
      }
      control={
        <form action={logout}>
          <button type="submit" className="btn btn-sm">
            <LogoutIcon width={14} height={14} aria-hidden />
            Log out
          </button>
        </form>
      }
    />
  );
}
