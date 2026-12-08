import { redirect } from "next/navigation";
import { AppHeader, PageContainer } from "@/components/app-header";
import { SettingsTabs } from "@/components/settings-tabs";
import { PersonAvatar, WorkspaceTile } from "@/components/team/avatars";
import { accountDeletion } from "@/lib/account";
import { auth, currentSession } from "@/lib/auth";
import { siteStore } from "@/lib/sites";
import { ROLE_LABEL } from "@/lib/teams-core";
import { DeleteAccountPanel, PasswordForm, ProfileForm, type DeletionBlockerView } from "./account-forms";
import { ResendVerification } from "./resend-verification";
import { LayersIcon, LockIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account · LogBeam" };

function Section({ title, icon, hint, children, tone, className = "" }: { title?: string; icon?: React.ReactNode; hint?: string; children: React.ReactNode; tone?: "danger"; className?: string }) {
  return (
    <section className={`card p-5 ${tone === "danger" ? "!border-critical/25" : ""} ${className}`}>
      {title && (
        <div className="mb-4">
          {icon ? <SectionTitle icon={icon}>{title}</SectionTitle> : <h2 className="font-display text-base font-semibold tracking-tight">{title}</h2>}
          {hint && <p className={`mt-1 text-xs leading-relaxed text-muted ${icon ? "sm:pl-[2.375rem]" : ""}`}>{hint}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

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
    <>
      <AppHeader email={user.email}>
        <PersonAvatar label={who} seed={user.id} size={22} />
        <span className="truncate text-sm font-medium">{who}</span>
      </AppHeader>
      <PageContainer>
        <SettingsTabs />

        <div className="grid items-start gap-5 [&>*]:min-w-0 lg:grid-cols-2">
          <div className="space-y-5">
            <Section>
              <div className="flex items-center gap-3.5">
                <PersonAvatar label={who} seed={user.id} size={48} />
                <div className="min-w-0">
                  <h2 className="truncate font-display text-base font-semibold tracking-tight">{who}</h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    {user.name && <span className="truncate">{user.email}</span>}
                    {user.emailVerifiedAt ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 font-semibold text-good">
                        <svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
                          <path d="M8 1.2 9.6 2.6l2.1-.2.6 2 1.8 1.1-.7 2 .7 2-1.8 1.1-.6 2-2.1-.2L8 14.8l-1.6-1.4-2.1.2-.6-2L1.9 10.5l.7-2-.7-2 1.8-1.1.6-2 2.1.2Z" />
                          <path d="m5.6 8.2 1.7 1.7 3.2-3.6" stroke="white" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Verified
                      </span>
                    ) : (
                      <ResendVerification />
                    )}
                  </div>
                </div>
              </div>
              <div className="mt-5 border-t border-line pt-5">
                <ProfileForm name={user.name ?? ""} />
              </div>
            </Section>

            {workspaces.length > 0 && (
              <Section title="Your workspaces" icon={<LayersIcon />} hint="Everywhere you belong. Switch between them from the account menu.">
                <div className="tray overflow-x-auto">
                  <table className="dtable min-w-[480px]">
                    <thead>
                      <tr>
                        <th className="text-left">Workspace</th>
                        <th className="w-36 text-left">Your role</th>
                        <th className="w-24 text-right">Sites</th>
                        <th className="w-28 text-right">
                          <span className="sr-only">Status</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {workspaces.map((w) => (
                        <tr key={w.id}>
                          <td>
                            <span className="flex min-w-0 items-center gap-2.5">
                              <WorkspaceTile name={w.name} id={w.id} size={26} />
                              <span className="truncate font-medium">{w.name}</span>
                            </span>
                          </td>
                          <td className="text-muted">{ROLE_LABEL[w.role]}</td>
                          <td className="tabular text-right">{siteCounts.get(w.id) ?? 0}</td>
                          <td className="text-right">{w.id === workspace.id && <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[0.6875rem] font-semibold text-accent">Current</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Section>
            )}
          </div>

          <Section title="Password" icon={<LockIcon />} hint="Changing it signs you out everywhere else. You stay signed in here.">
            <PasswordForm email={user.email} />
          </Section>
        </div>

        <Section tone="danger" className="mt-5">
          <DeleteAccountPanel
            deletes={deletion.deletes.map((w) => ({ id: w.id, name: w.name, sites: siteCounts.get(w.id) ?? 0 }))}
            leaves={deletion.leaves.map((w) => ({ id: w.id, name: w.name }))}
            blockers={blockers}
          />
        </Section>
      </PageContainer>
    </>
  );
}
