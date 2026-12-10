import { canGrant, canLeave, canManage, canManageMembers, INVITE_ROLES, INVITE_TTL_MS, type Role } from "@logbeam/auth";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "@/components/app-header";
import { EyeIcon, ShieldIcon } from "@/components/icons";
import { RowTile, SettingsGroup, SettingsRow, StatusPill } from "@/components/settings/settings-ui";
import { PageHeader } from "@/components/shell/page-header";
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

  return (
    <>
      <WorkspaceShell email={user.email} width="max-w-3xl">
        <PageHeader title="Members">Everyone in {workspace.name} sees every site and report. Roles decide who can change things.</PageHeader>

        <TeamView workspaceName={workspace.name} members={members} invites={invites} inviteRoles={inviteRoles} seats={{ limit: seats.limit }} roles={<RolesGroup actor={actor} />} />
      </WorkspaceShell>
    </>
  );
}

/** What each role may do, so nobody has to guess, as one row per role. The viewer's own role is marked. */
function RolesGroup({ actor }: { actor: Role }) {
  const roles = ["owner", "admin", "viewer"] as const;
  const icon = { owner: <CrownTile />, admin: <ShieldIcon width={16} height={16} />, viewer: <EyeIcon width={16} height={16} /> };
  return (
    <SettingsGroup title="Roles" hint="A workspace has one owner, changed only by handing it over">
      {roles.map((r) => (
        <SettingsRow
          key={r}
          compact
          icon={<RowTile>{icon[r]}</RowTile>}
          title={ROLE_LABEL[r]}
          hint={ABILITIES.filter((a) => a.roles.includes(r))
            .map((a, i) => (i === 0 ? a.label : a.label.charAt(0).toLowerCase() + a.label.slice(1)))
            .join(", ")}
          control={r === actor ? <StatusPill tone="good">Yours</StatusPill> : undefined}
        />
      ))}
    </SettingsGroup>
  );
}

function CrownTile() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden>
      <path d="M2 5.5 5 8l3-4.5L11 8l3-2.5-1.2 7H3.2Z" />
    </svg>
  );
}
