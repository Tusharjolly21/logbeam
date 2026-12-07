import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader, PageContainer, PageTitle } from "@/components/app-header";
import { Notice } from "@/components/card";
import { accountDeletion } from "@/lib/account";
import { currentSession } from "@/lib/auth";
import { siteStore } from "@/lib/sites";
import { ResendVerification } from "./resend-verification";
import { DeleteAccountForm, PasswordForm, ProfileForm } from "./account-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Account · LogBeam" };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "a, b and c" */
const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

export default async function AccountPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const { user, workspace } = session;
  const deletion = await accountDeletion(user.id);
  const siteCounts = await Promise.all(deletion.deletes.map(async (w) => (await siteStore().listSiteIds(w.id)).length));
  const sites = siteCounts.reduce((a, b) => a + b, 0);

  const deleting = deletion.deletes.map((w) => w.name);
  const summary =
    (deleting.length
      ? `I understand this deletes ${list(deleting)}${sites ? `, ${plural(sites, "site", "sites")} and all of their analytics` : ""}, and cannot be undone.`
      : "I understand this deletes my account and cannot be undone.") +
    (deletion.leaves.length ? ` I leave ${list(deletion.leaves.map((w) => w.name))}.` : "");

  return (
    <>
      <AppHeader email={user.email}>
        <span className="text-sm font-medium">Account</span>
      </AppHeader>
      <PageContainer width="max-w-3xl">
        <PageTitle title="Account">Your profile, password and account. These belong to you, not to {workspace.name}.</PageTitle>

        <div className="space-y-5">
          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold tracking-tight">Profile</h2>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Email</span>
              <span className="font-medium">{user.email}</span>
              {user.emailVerifiedAt ? <span className="chip">Verified</span> : <ResendVerification />}
            </div>
            <ProfileForm name={user.name ?? ""} />
          </section>

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold tracking-tight">Password</h2>
            <p className="mt-1 text-sm text-muted">Changing it signs you out on every other device.</p>
            <PasswordForm email={user.email} />
          </section>

          <section className="card border-critical/30 p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold tracking-tight">Delete account</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {deleting.length ? (
                <>
                  Deletes your account and {list(deleting)}, which only you are in
                  {sites ? `, with its ${plural(sites, "site", "sites")} and all of their analytics` : ""}.
                </>
              ) : (
                "Deletes your account."
              )}
              {deletion.leaves.length > 0 && <> You leave {list(deletion.leaves.map((w) => w.name))}; it stays for the others.</>}
            </p>
            {deletion.blockers.length > 0 ? (
              <div className="mt-4 space-y-3">
                {deletion.blockers.map((b) =>
                  b.reason === "has_members" ? (
                    <Notice key={b.workspace.id + b.reason} tone="warning" title={`You own ${b.workspace.name}, and others are in it.`}>
                      Make one of them the owner on the{" "}
                      <Link href="/settings/members" className="font-medium text-accent hover:underline">
                        Members
                      </Link>{" "}
                      page{b.workspace.id === workspace.id ? "" : ` (switch to ${b.workspace.name} first)`}, or remove them.
                    </Notice>
                  ) : (
                    <Notice key={b.workspace.id + b.reason} tone="warning" title={`${b.workspace.name} has a paid plan.`}>
                      Cancel it on the{" "}
                      <Link href="/billing" className="font-medium text-accent hover:underline">
                        Billing
                      </Link>{" "}
                      page{b.workspace.id === workspace.id ? "" : ` (switch to ${b.workspace.name} first)`}, so it stops charging.
                    </Notice>
                  ),
                )}
              </div>
            ) : (
              <DeleteAccountForm summary={summary} />
            )}
          </section>
        </div>
      </PageContainer>
    </>
  );
}
