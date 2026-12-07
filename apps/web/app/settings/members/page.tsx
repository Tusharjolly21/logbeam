import { canGrant, canLeave, canManage, canManageMembers, INVITE_ROLES, type Role } from "@logbeam/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader, PageContainer, PageTitle } from "@/components/app-header";
import { Notice } from "@/components/card";
import { currentSession } from "@/lib/auth";
import { teams } from "@/lib/teams";
import { ROLE_HELP, ROLE_LABEL } from "@/lib/teams-core";
import { changeRole, inviteMember, leaveWorkspace, removeMember, resendInvite, revokeInvite, transferOwnership } from "./actions";
import { ActionButton, InviteForm, RoleSelect } from "./member-forms";

export const dynamic = "force-dynamic";
export const metadata = { title: "Members · LogBeam" };

const DAY = 86_400_000;

function expiry(expiresAt: Date, now: Date): string {
  const days = Math.ceil((expiresAt.getTime() - now.getTime()) / DAY);
  if (days <= 0) return "Expired";
  return days === 1 ? "Expires in 1 day" : `Expires in ${days} days`;
}

function Avatar({ email, pending }: { email: string; pending?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ring-1 ${pending ? "bg-surface-0 text-muted ring-line" : "bg-accent/10 text-accent ring-accent/20"}`}
    >
      {(email[0] ?? "?").toUpperCase()}
    </span>
  );
}

export default async function MembersPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  const { user, workspace } = session;
  const me = { userId: user.id, workspaceId: workspace.id };
  const [roster, seats] = await Promise.all([teams().roster(me), teams().seatUsage(workspace.id)]);
  if (!roster.ok) redirect("/dashboard");
  const { members, invites } = roster.value;
  const now = new Date();
  const manager = canManageMembers(workspace.role);
  const full = seats.limit !== null && seats.used >= seats.limit;
  const grantable = INVITE_ROLES.filter((r) => canGrant(workspace.role, r)).map((r) => ({ value: r, label: ROLE_LABEL[r], help: ROLE_HELP[r] }));
  const roleChoices = (target: Role) => INVITE_ROLES.filter((r) => canGrant(workspace.role, r) || r === target).map((r) => ({ value: r, label: ROLE_LABEL[r] }));

  return (
    <>
      <AppHeader email={user.email}>
        <span className="text-sm font-medium">Members</span>
      </AppHeader>
      <PageContainer width="max-w-3xl">
        <PageTitle title="Members">
          Everyone in {workspace.name} sees all of its sites. Owners and admins can change settings and invite people; viewers can only look.
        </PageTitle>

        <div className="space-y-5">
          {manager && (
            <section className="card p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-semibold tracking-tight">Invite someone</h2>
                <p className="text-sm text-muted">
                  {seats.limit === null ? `${seats.used} ${seats.used === 1 ? "person" : "people"}` : `${seats.used} of ${seats.limit} seats used`}
                </p>
              </div>
              {full ? (
                <div className="mt-4">
                  <Notice tone="warning" title="Every seat is taken.">
                    {seats.limit === 0 ? "Choose a plan to invite people. " : `Your plan includes ${seats.limit} seat${seats.limit === 1 ? "" : "s"}. `}
                    <Link href="/billing" className="font-medium text-accent hover:underline">
                      See plans with more seats
                    </Link>
                    {seats.used > 1 ? ", or remove someone below." : "."}
                  </Notice>
                </div>
              ) : (
                <InviteForm action={inviteMember} roles={grantable} />
              )}
            </section>
          )}

          <section className="card p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold tracking-tight">People</h2>
            <ul className="mt-3 divide-y divide-line">
              {members.map((m) => {
                const self = m.userId === user.id;
                const editable = !self && canManage(workspace.role, m.role);
                return (
                  <li key={m.userId} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar email={m.name ?? m.email} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {m.name ?? m.email}
                          {self && <span className="font-normal text-muted"> (you)</span>}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {m.name ? `${m.email} · ` : ""}
                          {ROLE_LABEL[m.role]} · joined {m.joinedAt.toISOString().slice(0, 10)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {editable && <RoleSelect action={changeRole} userId={m.userId} role={m.role} roles={roleChoices(m.role)} />}
                      {editable && (
                        <ActionButton action={removeMember} fields={{ userId: m.userId }} label="Remove" confirm={`Remove ${m.email}?`} tone="danger" />
                      )}
                      {!self && workspace.role === "owner" && (
                        <ActionButton
                          action={transferOwnership}
                          fields={{ userId: m.userId }}
                          label="Make owner"
                          confirm="You will become an admin."
                        />
                      )}
                      {self && canLeave(m.role) && (
                        <ActionButton action={leaveWorkspace} fields={{}} label="Leave" confirm={`Leave ${workspace.name}?`} tone="danger" />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {invites.length > 0 && (
            <section className="card p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold tracking-tight">Invitations</h2>
              <ul className="mt-3 divide-y divide-line">
                {invites.map((i) => {
                  const live = i.expiresAt.getTime() > now.getTime();
                  return (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar email={i.email} pending />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{i.email}</p>
                          <p className={`text-xs ${live ? "text-muted" : "text-warning"}`}>
                            {ROLE_LABEL[i.role]} · {expiry(i.expiresAt, now)}
                          </p>
                        </div>
                      </div>
                      {manager && canGrant(workspace.role, i.role) && (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <ActionButton action={resendInvite} fields={{ email: i.email, role: i.role }} label="Resend" />
                          <ActionButton action={revokeInvite} fields={{ inviteId: i.id }} label="Withdraw" confirm="Withdraw this invitation?" tone="danger" />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </PageContainer>
    </>
  );
}
