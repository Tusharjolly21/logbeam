import { canGrant, canLeave, canManage, canManageMembers, INVITE_ROLES, INVITE_TTL_MS, type Role } from "@logbeam/auth";
import { redirect } from "next/navigation";
import { AppHeader, PageContainer } from "@/components/app-header";
import { CheckIcon, MailIcon, PeopleIcon, PersonIcon, ShieldIcon } from "@/components/icons";
import { SectionTitle } from "@/components/section-title";
import { Kpi } from "@/components/kpi";
import { SettingsTabs } from "@/components/settings-tabs";
import { WorkspaceTile } from "@/components/team/avatars";
import { confirmEmailFirst, currentSession } from "@/lib/auth";
import { teams } from "@/lib/teams";
import { ROLE_HELP, ROLE_LABEL } from "@/lib/teams-core";
import { TeamView, type InviteRowData, type MemberRowData } from "./team-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Members · LogBeam" };

const DAY = 86_400_000;
const date = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function expiry(expiresAt: Date, now: Date): string {
  const days = Math.ceil((expiresAt.getTime() - now.getTime()) / DAY);
  if (days <= 0) return "Expired";
  return days === 1 ? "Expires tomorrow" : `Expires in ${days} days`;
}

/** What each role may do, shown under the list so nobody has to guess. */
const ABILITIES: { label: string; roles: Role[] }[] = [
  { label: "See every site and report", roles: ["owner", "admin", "viewer"] },
  { label: "Add sites, goals and funnels", roles: ["owner", "admin"] },
  { label: "Invite people and manage the plan", roles: ["owner", "admin"] },
  { label: "Hand the workspace to someone else", roles: ["owner"] },
];

export default async function MembersPage() {
  const session = await currentSession();
  if (!session) redirect("/login");
  confirmEmailFirst(session.user);
  const { user, workspace } = session;
  const me = { userId: user.id, workspaceId: workspace.id };
  const [roster, seats] = await Promise.all([teams().roster(me), teams().seatUsage(workspace.id)]);
  if (!roster.ok) redirect("/dashboard");
  const now = new Date();
  const actor = workspace.role;
  const option = (r: Exclude<Role, "owner">) => ({ value: r, label: ROLE_LABEL[r], help: ROLE_HELP[r] });

  const members: MemberRowData[] = roster.value.members.map((m) => {
    const self = m.userId === user.id;
    const editable = !self && canManage(actor, m.role);
    return {
      userId: m.userId,
      name: m.name,
      email: m.email,
      role: m.role,
      roleLabel: ROLE_LABEL[m.role],
      joined: date.format(m.joinedAt),
      self,
      roleOptions: editable ? INVITE_ROLES.filter((r) => canGrant(actor, r) || r === m.role).map(option) : [],
      canRemove: editable,
      canMakeOwner: !self && actor === "owner",
      canLeave: self && canLeave(m.role),
    };
  });
  const invites: InviteRowData[] = roster.value.invites.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    roleLabel: ROLE_LABEL[i.role],
    expiry: expiry(i.expiresAt, now),
    left: Math.max(0, Math.min(1, (i.expiresAt.getTime() - now.getTime()) / INVITE_TTL_MS)),
    canManage: canManageMembers(actor) && canGrant(actor, i.role),
  }));
  const inviteRoles = canManageMembers(actor) ? INVITE_ROLES.filter((r) => canGrant(actor, r)).map(option) : [];

  const pendingInvites = invites.filter((i) => i.left > 0).length;
  const editors = members.filter((m) => m.role !== "viewer").length;

  return (
    <>
      <AppHeader email={user.email}>
        <WorkspaceTile name={workspace.name} id={workspace.id} size={22} />
        <span className="truncate text-sm font-medium">{workspace.name}</span>
      </AppHeader>
      <PageContainer>
        <SettingsTabs />

        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0 lg:grid-cols-4">
          <Kpi label="Members" icon={<PeopleIcon />} value={members.length} change={null} />
          <Kpi label="Can make changes" icon={<ShieldIcon />} value={editors} change={null} hint="The owner and admins" />
          <Kpi label="Open invitations" icon={<MailIcon />} value={pendingInvites} change={null} />
          <Kpi
            label="Seats used"
            icon={<PersonIcon />}
            value={seats.limit === null ? `${members.length + pendingInvites}` : `${members.length + pendingInvites} of ${seats.limit}`}
            change={null}
            hint="Members plus open invitations"
          />
        </div>
        <p className="mb-5 mt-2 text-xs text-muted">Everyone in {workspace.name} sees every site and report. Roles decide who can change things.</p>

        <TeamView workspaceName={workspace.name} members={members} invites={invites} inviteRoles={inviteRoles} seats={{ limit: seats.limit }} roles={<RolesCard actor={actor} />} />
      </PageContainer>
    </>
  );
}

/** What each role may do, so nobody has to guess. The viewer's own role is highlighted. */
function RolesCard({ actor }: { actor: Role }) {
  const roles = ["owner", "admin", "viewer"] as const;
  return (
    <section className="card p-5" aria-labelledby="roles-title">
      <SectionTitle id="roles-title" icon={<ShieldIcon />}>
        Roles
      </SectionTitle>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Yours is <span className="font-medium text-accent">{ROLE_LABEL[actor]}</span>. A workspace has one owner, changed only by handing it over.
      </p>
      <div className="tray mt-4 overflow-x-auto">
        <table className="dtable min-w-[480px]">
          <thead>
            <tr>
              <th className="text-left">What they can do</th>
              {roles.map((r) => (
                <th key={r} className={`w-24 text-center ${r === actor ? "!text-accent" : ""}`}>
                  {ROLE_LABEL[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ABILITIES.map((a) => (
              <tr key={a.label}>
                <td>{a.label}</td>
                {roles.map((r) => (
                  <td key={r} className="text-center">
                    {a.roles.includes(r) ? (
                      <CheckIcon className="inline text-accent" aria-hidden={false} aria-label="Yes" strokeWidth={1.8} />
                    ) : (
                      <span className="text-line-strong" aria-label="No">
                        –
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
