import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/app-header";
import { LayersIcon, MailIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { PageHeader } from "@/components/shell/page-header";
import { PersonAvatar } from "@/components/team/avatars";
import { accountDeletion } from "@/lib/account";
import { auth, currentSession } from "@/lib/auth";
import { siteStore } from "@/lib/sites";
import { ROLE_LABEL } from "@/lib/teams-core";
import { DeleteAccountRow, DisplayNameRow, PasswordRow, type DeletionBlockerView } from "./account-forms";
import { LogOutRow } from "./log-out-row";
import { ResendVerification } from "./resend-verification";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account · LogBeam" };

const sitesWord = (n: number) => (n === 0 ? "No sites" : `${n} ${n === 1 ? "site" : "sites"}`);

/** Your account: who you are, how you sign in, the workspaces you belong to, and deleting it all. */
export default async function AccountPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const { user, workspace } = session;
  const [deletion, workspaces] = await Promise.all([accountDeletion(user.id), auth().service.workspacesFor(user.id)]);
  const siteCounts = new Map(await Promise.all(workspaces.map(async (w) => [w.id, (await siteStore().listSiteIds(w.id)).length] as const)));
  const switchHint = (id: string, name: string) => (id === workspace.id ? "" : ` Switch to ${name} first, from the account menu.`);
  const blockers: DeletionBlockerView[] = deletion.blockers.map((b) =>
    b.reason === "has_members"
      ? {
          key: `${b.workspace.id}-members`,
          title: `Hand over ${b.workspace.name}`,
          text: `Others are in it, so it needs a new owner.${switchHint(b.workspace.id, b.workspace.name)}`,
          href: "/settings/members",
          linkLabel: "Open Members",
        }
      : {
          key: `${b.workspace.id}-billing`,
          title: `Cancel the plan of ${b.workspace.name}`,
          text: `It would keep charging after the workspace is gone.${switchHint(b.workspace.id, b.workspace.name)}`,
          href: "/billing",
          linkLabel: "Open Billing",
        },
  );
  const who = user.name || user.email;

  return (
    <WorkspaceShell email={user.email} width="max-w-3xl">
      <PageHeader title="Account" />

      <div className="space-y-7 pb-4">
        <div className="flex items-center gap-4">
          <PersonAvatar label={who} seed={user.id} size={52} />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-[-0.01em]">{who}</h2>
            <p className="truncate text-sm text-muted">{user.name ? user.email : "Add a display name so teammates know it's you."}</p>
          </div>
        </div>

        <SettingsGroup title="Profile">
          <DisplayNameRow name={user.name ?? ""} />
          <SettingsRow
            icon={<RowTile><MailIcon width={16} height={16} /></RowTile>}
            title="Email"
            hint={<span className="block truncate">{user.email}</span>}
            control={user.emailVerifiedAt ? <StatusPill tone="good">Verified</StatusPill> : <ResendVerification />}
          />
        </SettingsGroup>

        <SettingsGroup title="Sign-in">
          <PasswordRow email={user.email} />
          <LogOutRow email={user.email} />
        </SettingsGroup>

        {workspaces.length > 0 && (
          <SettingsGroup title="Your workspaces" hint="Switch between them from the account menu.">
            {workspaces.map((w) => (
              <SettingsRow
                key={w.id}
                compact
                icon={<RowTile><LayersIcon width={16} height={16} /></RowTile>}
                title={<span className="block truncate">{w.name}</span>}
                hint={`${ROLE_LABEL[w.role]} · ${sitesWord(siteCounts.get(w.id) ?? 0)}`}
                control={w.id === workspace.id ? <StatusPill tone="good">Current</StatusPill> : undefined}
              />
            ))}
          </SettingsGroup>
        )}

        <SettingsGroup title="Danger zone">
          <DeleteAccountRow
            deletes={deletion.deletes.map((w) => ({ id: w.id, name: w.name, sites: siteCounts.get(w.id) ?? 0 }))}
            leaves={deletion.leaves.map((w) => ({ id: w.id, name: w.name }))}
            blockers={blockers}
          />
        </SettingsGroup>
      </div>
    </WorkspaceShell>
  );
}
